"""Google-specific imports and wire formats stay in this adapter.

Verified against https://googleapis.github.io/python-genai/ : asynchronous
generate_content_stream, FunctionDeclaration, explicit function responses.
"""
from collections.abc import AsyncIterator, Callable

from google import genai
from google.genai import errors, types

from .base import LLMError, TextDelta, ToolCall


def translate_api_error(exc: errors.APIError) -> LLMError:
    if exc.code == 429:
        return LLMError('quota_exceeded', 'Gemini kotası veya istek sınırı doldu. Biraz sonra tekrar deneyin; gerekirse API kotanızı kontrol edin.', 429)
    if exc.code in (400, 401, 403):
        return LLMError('provider_configuration', 'Gemini isteği reddetti. Backend API anahtarını, model erişimini ve yapılandırmayı kontrol edin.', 503)
    if exc.code == 404:
        return LLMError('model_unavailable', 'Seçilen Gemini modeli bulunamadı. GEMINI_MODEL ayarını kontrol edin.', 503)
    return LLMError('provider_unavailable', 'Gemini şu anda yanıt veremiyor. Lütfen tekrar deneyin.')


class GeminiLLM:
    def __init__(self, api_key: str, model: str):
        self.model = model
        # Explicit key prevents GOOGLE_API_KEY or other SDK defaults taking over.
        self.client = genai.Client(api_key=api_key, vertexai=False,
                                   http_options=types.HttpOptions(timeout=60000))

    async def close(self) -> None:
        await self.client.aio.aclose()
        self.client.close()

    async def stream(self, *, system: str, messages: list[dict[str, str]],
                     tools: list[dict], handle_tool: Callable[[ToolCall], dict]) -> AsyncIterator[TextDelta]:
        contents = [types.Content(role='model' if m['role'] == 'assistant' else 'user',
                                  parts=[types.Part(text=m['text'])]) for m in messages]
        declarations = [types.FunctionDeclaration(**tool) for tool in tools]
        try:
            # One proposal round, then one text-only explanation. No tool is executed.
            for round_index in range(2):
                config = types.GenerateContentConfig(
                    system_instruction=system, max_output_tokens=2048,
                    tools=[types.Tool(function_declarations=declarations)],
                    automatic_function_calling=types.AutomaticFunctionCallingConfig(disable=True),
                    tool_config=types.ToolConfig(function_calling_config=types.FunctionCallingConfig(
                        mode='AUTO' if round_index == 0 else 'NONE')),
                )
                parts = []
                finish = None
                stream = await self.client.aio.models.generate_content_stream(
                    model=self.model, contents=contents, config=config)
                try:
                    async for chunk in stream:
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
                                yield TextDelta(part.text)
                finally:
                    await stream.aclose()
                if finish != types.FinishReason.STOP:
                    raise LLMError('incomplete_response', 'Gemini yanıtı tamamlayamadı. Daha kısa bir soruyla tekrar deneyin.')
                calls = [p.function_call for p in parts if p.function_call]
                if not calls:
                    return
                if round_index or len(calls) > 8:
                    raise LLMError('invalid_tool_calls', 'Yanıtta desteklenmeyen sayıda komut var. İsteği sadeleştirin.')
                responses = []
                for call in calls:
                    result = handle_tool(ToolCall(call.name or '', dict(call.args or {})))
                    responses.append(types.Part(function_response=types.FunctionResponse(
                        name=call.name, id=call.id, response=result)))
                contents.extend([types.Content(role='model', parts=parts),
                                 types.Content(role='user', parts=responses)])
        except errors.APIError as exc:
            raise translate_api_error(exc) from None
