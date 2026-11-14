import asyncio
from types import SimpleNamespace

import pytest
from google.genai import types, errors

from app.chat.tools import tool_definitions, validate_tool
from app.llm.base import LLMError
from app.llm.gemini import GeminiLLM, translate_api_error


def chunk(parts, finish=None):
    return types.GenerateContentResponse(candidates=[types.Candidate(
        content=types.Content(role='model', parts=parts), finish_reason=finish)])


class StubModels:
    def __init__(self, rounds):
        self.rounds = iter(rounds)
        self.requests = []

    async def generate_content_stream(self, **kwargs):
        self.requests.append(kwargs)
        async def stream():
            for response in next(self.rounds):
                yield response
        return stream()


def adapter(rounds):
    models = StubModels(rounds)
    llm = GeminiLLM.__new__(GeminiLLM)
    llm.model = 'test-model'
    llm.client = SimpleNamespace(aio=SimpleNamespace(models=models))
    return llm, models


def collect(llm, handler):
    async def run():
        return [item.text async for item in llm.stream(system='system',
            messages=[{'role': 'user', 'text': 'Mars'}], tools=tool_definitions(), handle_tool=handler)]
    return asyncio.run(run())


def test_real_sdk_types_and_tool_roundtrip_preserve_signatures():
    signature = b'test-thought-signature'
    call = types.Part(function_call=types.FunctionCall(name='focus_planet', args={'target': 'mars'}, id='call-1'),
                      thought_signature=signature)
    llm, models = adapter([[chunk([call], 'STOP')],
                          [chunk([types.Part(text='İstek ')]), chunk([types.Part(text='kaydedildi.')], 'STOP')]])
    recorded = []
    def handler(tool):
        recorded.append(validate_tool(tool))
        return {'status': 'recorded', 'executed': False}
    assert collect(llm, handler) == ['İstek ', 'kaydedildi.']
    assert recorded == [{'action': 'focus_planet', 'target': 'mars'}]
    assert models.requests[0]['config'].automatic_function_calling.disable
    assert models.requests[1]['config'].tool_config.function_calling_config.mode == 'NONE'
    assert models.requests[1]['contents'][-2].parts[0].thought_signature == signature
    response = models.requests[1]['contents'][-1].parts[0].function_response
    assert response.id == 'call-1' and response.response['executed'] is False


def test_thoughts_are_not_sent_to_frontend():
    llm, _ = adapter([[chunk([types.Part(text='private reasoning', thought=True), types.Part(text='Answer')], 'STOP')]])
    assert collect(llm, lambda _: {}) == ['Answer']


@pytest.mark.parametrize('finish', ['MAX_TOKENS', 'SAFETY', None])
def test_incomplete_response_is_an_error(finish):
    llm, _ = adapter([[chunk([types.Part(text='partial')], finish)]])
    with pytest.raises(LLMError, match='tamamlayamadı'):
        collect(llm, lambda _: {})


@pytest.mark.parametrize('status,code', [(429, 'quota_exceeded'), (403, 'provider_configuration'),
                                       (404, 'model_unavailable'), (503, 'provider_unavailable')])
def test_api_errors_are_sanitized(status, code):
    error = errors.APIError(status, {'error': {'message': 'private-request-content'}})
    public = translate_api_error(error)
    assert public.code == code
    assert 'private-request-content' not in public.message
