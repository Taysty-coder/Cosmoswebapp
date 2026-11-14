"""Google-specific imports and wire formats stay in this adapter.

Verified against https://googleapis.github.io/python-genai/ : asynchronous
generate_content_stream, FunctionDeclaration, explicit function responses.
"""
import asyncio
from collections.abc import AsyncIterator, Callable
from contextlib import aclosing

import httpx
from google import genai
from google.genai import errors, types

from .base import LLMError, TextDelta, ToolCall

MAX_TOOL_ROUNDS = 4
# 503: model aşırı yüklü, istek hemen reddedilir -> kısa beklemelerle aynı model yeniden denenir.
# 504: istek kabul edilip süresinde yanıtlanamaz -> beklemeden yedek modele geçilir.
# Yanıt hiç gelmezse (ilk parça FIRST_CHUNK_TIMEOUT içinde gelmez ya da bağlantı zaman aşımına
# uğrar) Google hata döndürmez; bu durum da 504 gibi ele alınır.
RETRY_SAME_MODEL = {500, 503}
OVERLOADED = RETRY_SAME_MODEL | {504}
# 429: asıl modelin kotası ya da istek sınırı doldu. Beklemek işe yaramaz (günlük kota saatlerce
# açılmaz); kotası ayrı olan yedek modele beklemeden geçilir. Yedek yoksa kota hatası bildirilir.
USE_FALLBACK = OVERLOADED | {429}
RETRY_DELAYS = (1.0, 3.0)
FIRST_CHUNK_TIMEOUT = 20.0
FINAL_ROUND_NOTE = ('SYSTEM NOTE: the tool budget for this answer is used up. Do not call any more tools. '
                    'Write the final answer now in plain text, using only the tool results above.')


class Stalled(Exception):
    """Model süresinde yanıt vermedi. Sağlayıcı hatası değil, istemci tarafında saptanır."""
    code = 504


def translate_api_error(exc: errors.APIError) -> LLMError:
    if exc.code == 429:
        return LLMError('quota_exceeded', 'Gemini kotası veya istek sınırı doldu. Biraz sonra tekrar deneyin; gerekirse API kotanızı kontrol edin.', 429)
    if exc.code in (400, 401, 403):
        return LLMError('provider_configuration', 'Gemini isteği reddetti. Backend API anahtarını, model erişimini ve yapılandırmayı kontrol edin.', 503)
    if exc.code == 404:
        return LLMError('model_unavailable', 'Seçilen Gemini modeli bulunamadı. GEMINI_MODEL ayarını kontrol edin.', 503)
    return LLMError('provider_unavailable', 'Gemini şu anda yanıt veremiyor. Lütfen tekrar deneyin.')


class GeminiLLM:
    fallback_model = ''
    retry_delays = RETRY_DELAYS
    first_chunk_timeout = FIRST_CHUNK_TIMEOUT
    sleep = staticmethod(asyncio.sleep)

    def __init__(self, api_key: str, model: str, fallback_model: str = ''):
        self.model = model
        self.fallback_model = fallback_model if fallback_model != model else ''
        # Explicit key prevents GOOGLE_API_KEY or other SDK defaults taking over.
        self.client = genai.Client(api_key=api_key, vertexai=False,
                                   http_options=types.HttpOptions(timeout=60000))

    async def close(self) -> None:
        await self.client.aio.aclose()
        self.client.close()

    async def _chunks(self, model: str, contents: list, config) -> AsyncIterator:
        """Bir model çağrısının parçaları. Yanıt gelmezse `Stalled` fırlatır."""
        stream = None
        try:
            try:
                async with asyncio.timeout(self.first_chunk_timeout):
                    stream = await self.client.aio.models.generate_content_stream(
                        model=model, contents=contents, config=config)
                    iterator = aiter(stream)
                    first = await anext(iterator, None)
            except TimeoutError:
                raise Stalled() from None
            if first is None:
                return
            yield first
            async for chunk in iterator:
                yield chunk
        except httpx.TimeoutException:
            raise Stalled() from None
        finally:
            if stream is not None:
                await stream.aclose()

    async def stream(self, *, system: str, messages: list[dict[str, str]],
                     tools: list[dict], handle_tool: Callable[[ToolCall], dict]) -> AsyncIterator[TextDelta]:
        contents = [types.Content(role='model' if m['role'] == 'assistant' else 'user',
                                  parts=[types.Part(text=m['text'])]) for m in messages]
        declarations = [types.FunctionDeclaration(**tool) for tool in tools]
        model = self.model  # bu yanıt boyunca kullanılan model; aşırı yükte yedeğe geçebilir
        primary_error = None
        try:
            # Up to MAX_TOOL_ROUNDS rounds of tool calls, then one text-only answer.
            for round_index in range(MAX_TOOL_ROUNDS + 1):
                config = types.GenerateContentConfig(
                    system_instruction=system, max_output_tokens=4096,
                    tools=[types.Tool(function_declarations=declarations)],
                    automatic_function_calling=types.AutomaticFunctionCallingConfig(disable=True),
                    tool_config=types.ToolConfig(function_calling_config=types.FunctionCallingConfig(
                        mode='AUTO' if round_index < MAX_TOOL_ROUNDS else 'NONE')),
                )
                attempt = 0
                while True:
                    parts = []
                    finish = None
                    emitted = False
                    try:
                        async with aclosing(self._chunks(model, contents, config)) as chunks:
                            async for chunk in chunks:
                                if chunk.prompt_feedback and chunk.prompt_feedback.block_reason:
                                    raise LLMError('response_blocked', 'Gemini bu isteğe yanıt üretemedi. Sorunuzu yeniden ifade edin.')
                                if not chunk.candidates:
                                    continue
                                candidate = chunk.candidates[0]
                                if candidate.finish_reason:
                                    finish = candidate.finish_reason
                                for part in (candidate.content.parts if candidate.content else []) or []:
                                    parts.append(part)  # Includes thought signatures required for follow-up.
                                    if part.text and not part.thought:
                                        emitted = True
                                        yield TextDelta(part.text)
                        break
                    except (errors.APIError, Stalled) as exc:
                        if primary_error is not None:
                            raise primary_error from None  # yedek model de başarısız: asıl hata bildirilir
                        # Kullanıcıya metin gittiyse yeniden denemek yanıtı ikiye katlar.
                        if exc.code not in USE_FALLBACK or emitted:
                            raise
                        if exc.code in RETRY_SAME_MODEL and attempt < len(self.retry_delays):
                            await self.sleep(self.retry_delays[attempt])
                            attempt += 1
                            continue
                        # Yedeğe yalnızca ilk turda geçilir: sonraki turlarda geçmiş, asıl modelin
                        # düşünce imzalarını taşır ve başka bir model bunları reddedebilir.
                        if round_index == 0 and self.fallback_model:
                            primary_error, model = exc, self.fallback_model
                            continue
                        raise
                if finish != types.FinishReason.STOP:
                    raise LLMError('incomplete_response', 'Gemini yanıtı tamamlayamadı. Daha kısa bir soruyla tekrar deneyin.')
                calls = [p.function_call for p in parts if p.function_call]
                if not calls:
                    return
                if round_index >= MAX_TOOL_ROUNDS:
                    # Some models still emit a call with mode NONE. It is not executed; the text
                    # already streamed stands, and an answer with no text is rejected by the caller.
                    return
                if len(calls) > 8:
                    raise LLMError('invalid_tool_calls', 'Yanıtta desteklenmeyen sayıda komut var. İsteği sadeleştirin.')
                responses = []
                for call in calls:
                    result = handle_tool(ToolCall(call.name or '', dict(call.args or {})))
                    responses.append(types.Part(function_response=types.FunctionResponse(
                        name=call.name, id=call.id, response=result)))
                if round_index == MAX_TOOL_ROUNDS - 1:
                    responses.append(types.Part(text=FINAL_ROUND_NOTE))
                contents.extend([types.Content(role='model', parts=parts),
                                 types.Content(role='user', parts=responses)])
        except errors.APIError as exc:
            raise translate_api_error(exc) from None
        except Stalled:
            raise LLMError('provider_unavailable', 'Gemini süresinde yanıt vermedi. Lütfen tekrar deneyin.') from None
