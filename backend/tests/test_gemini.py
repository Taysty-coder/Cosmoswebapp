import asyncio
from types import SimpleNamespace

import pytest
from google.genai import types, errors

from app.chat.tools import tool_definitions
from app.llm.base import LLMError
from app.llm.gemini import MAX_TOOL_ROUNDS, GeminiLLM, translate_api_error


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
            messages=[{'role': 'user', 'text': 'Ankara'}], tools=tool_definitions(['site-a', 'site-b']),
            handle_tool=handler)]
    return asyncio.run(run())


def tool_part(name, args, call_id, signature=None):
    return types.Part(function_call=types.FunctionCall(name=name, args=args, id=call_id), thought_signature=signature)


def test_real_sdk_types_and_tool_roundtrip_preserve_signatures():
    signature = b'test-thought-signature'
    llm, models = adapter([[chunk([tool_part('get_site_analysis', {'site': 'site-a'}, 'call-1', signature)], 'STOP')],
                          [chunk([types.Part(text='Eğilim ')]), chunk([types.Part(text='hesaplandı.')], 'STOP')]])
    received = []
    def handler(tool):
        received.append((tool.name, tool.arguments))
        return {'status': 'ok', 'findings': [{'id': 'trend:site-a:T2M'}]}
    assert collect(llm, handler) == ['Eğilim ', 'hesaplandı.']
    assert received == [('get_site_analysis', {'site': 'site-a'})]
    assert models.requests[0]['config'].automatic_function_calling.disable
    declared = models.requests[0]['config'].tools[0].function_declarations
    assert [d.name for d in declared] == ['get_site_analysis', 'compare_sites', 'find_cases', 'suggest_analysis']
    assert models.requests[1]['contents'][-2].parts[0].thought_signature == signature
    response = models.requests[1]['contents'][-1].parts[0].function_response
    assert response.id == 'call-1' and response.response['findings'][0]['id'] == 'trend:site-a:T2M'


def test_several_tool_rounds_then_text_only_final_round():
    rounds = [[chunk([tool_part('find_cases', {}, f'call-{index}')], 'STOP')] for index in range(MAX_TOOL_ROUNDS)]
    llm, models = adapter(rounds + [[chunk([types.Part(text='Özet.')], 'STOP')]])
    calls = []
    assert collect(llm, lambda tool: calls.append(tool.name) or {'status': 'ok'}) == ['Özet.']
    assert calls == ['find_cases'] * MAX_TOOL_ROUNDS
    modes = [request['config'].tool_config.function_calling_config.mode for request in models.requests]
    assert modes == ['AUTO'] * MAX_TOOL_ROUNDS + ['NONE']
    assert len(models.requests[-1]['contents']) == 1 + 2 * MAX_TOOL_ROUNDS
    # Son turdan önce modele araç bütçesinin bittiği söylenir.
    assert 'Do not call any more tools' in models.requests[-1]['contents'][-1].parts[-1].text

def test_tool_call_in_the_text_only_round_is_ignored_not_executed_or_looped():
    rounds = [[chunk([tool_part('find_cases', {}, f'call-{index}')], 'STOP')] for index in range(MAX_TOOL_ROUNDS)]
    final = [chunk([types.Part(text='Özet.'), tool_part('find_cases', {}, 'call-extra')], 'STOP')]
    llm, models = adapter(rounds + [final])
    calls = []
    assert collect(llm, lambda tool: calls.append(tool.name) or {'status': 'ok'}) == ['Özet.']
    assert len(calls) == MAX_TOOL_ROUNDS and len(models.requests) == MAX_TOOL_ROUNDS + 1


def test_too_many_calls_in_one_round_is_an_error():
    llm, _ = adapter([[chunk([tool_part('find_cases', {}, f'call-{index}') for index in range(9)], 'STOP')]])
    with pytest.raises(LLMError, match='desteklenmeyen'):
        collect(llm, lambda _: {'status': 'ok'})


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
