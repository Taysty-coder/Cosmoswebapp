import asyncio
from types import SimpleNamespace

import httpx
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
    assert [d.name for d in declared] == ['compare_emissions', 'reduction_scenario', 'get_projection', 'get_site_analysis', 'get_site_outlook', 'compare_sites', 'find_cases', 'suggest_analysis']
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


# --- Aşırı yük (503/504): yeniden deneme ve yedek model -------------------------

HANG = object()  # istek kabul edilir ama yanıt hiç gelmez


class FlakyModels:
    """Sıradaki öğe bir hata ise çağrıda fırlatır; liste ise akış olarak döner."""

    def __init__(self, script):
        self.script = iter(script)
        self.models = []

    async def generate_content_stream(self, **kwargs):
        self.models.append(kwargs['model'])
        item = next(self.script)
        if item is HANG:
            await asyncio.sleep(3600)
        if isinstance(item, Exception):
            raise item

        async def stream():
            for response in item:
                if response is HANG:
                    await asyncio.sleep(3600)
                if isinstance(response, Exception):
                    raise response
                yield response
        return stream()


def overloaded(status):
    return errors.APIError(status, {'error': {'message': 'high demand'}})


def flaky(script, fallback='backup-model'):
    models = FlakyModels(script)
    llm = GeminiLLM.__new__(GeminiLLM)
    llm.model, llm.fallback_model = 'test-model', fallback
    llm.client = SimpleNamespace(aio=SimpleNamespace(models=models))
    llm.waits = []

    async def sleep(seconds):
        llm.waits.append(seconds)
    llm.sleep = sleep
    return llm, models


OK = [chunk([types.Part(text='Yanıt.')], 'STOP')]


def test_503_is_retried_on_the_same_model_with_backoff():
    llm, models = flaky([overloaded(503), overloaded(503), OK])
    assert collect(llm, lambda _: {}) == ['Yanıt.']
    assert models.models == ['test-model'] * 3 and llm.waits == [1.0, 3.0]


def test_persistent_503_falls_back_to_backup_model():
    llm, models = flaky([overloaded(503)] * 3 + [OK])
    assert collect(llm, lambda _: {}) == ['Yanıt.']
    assert models.models == ['test-model'] * 3 + ['backup-model']


def test_504_goes_straight_to_backup_model_without_waiting():
    llm, models = flaky([overloaded(504), OK])
    assert collect(llm, lambda _: {}) == ['Yanıt.']
    assert models.models == ['test-model', 'backup-model'] and llm.waits == []


def test_backup_model_serves_the_rest_of_the_answer():
    tool_round = [chunk([tool_part('find_cases', {}, 'call-1')], 'STOP')]
    llm, models = flaky([overloaded(504), tool_round, OK])
    assert collect(llm, lambda _: {'status': 'ok'}) == ['Yanıt.']
    assert models.models == ['test-model', 'backup-model', 'backup-model']


def test_backup_failure_reports_the_original_error():
    llm, _ = flaky([overloaded(504), errors.APIError(404, {'error': {'message': 'no such model'}})])
    with pytest.raises(LLMError) as raised:
        collect(llm, lambda _: {})
    assert raised.value.code == 'provider_unavailable'


def test_without_backup_model_the_error_is_reported_after_retries():
    llm, models = flaky([overloaded(503)] * 3, fallback='')
    with pytest.raises(LLMError) as raised:
        collect(llm, lambda _: {})
    assert raised.value.code == 'provider_unavailable' and len(models.models) == 3


def test_no_retry_after_text_was_already_sent():
    llm, models = flaky([[chunk([types.Part(text='Yarım ')]), overloaded(503)], OK])
    with pytest.raises(LLMError):
        collect(llm, lambda _: {})
    assert models.models == ['test-model']


def test_no_model_switch_in_later_tool_rounds():
    tool_round = [chunk([tool_part('find_cases', {}, 'call-1')], 'STOP')]
    llm, models = flaky([tool_round, overloaded(504), OK])
    with pytest.raises(LLMError):
        collect(llm, lambda _: {'status': 'ok'})
    assert 'backup-model' not in models.models


@pytest.mark.parametrize('status', [403, 404])
def test_other_errors_are_not_retried(status):
    llm, models = flaky([overloaded(status), OK])
    with pytest.raises(LLMError):
        collect(llm, lambda _: {})
    assert len(models.models) == 1


# --- Yanıt hiç gelmezse (Google hata döndürmez) -------------------------------------

def stalling(script, fallback='backup-model'):
    llm, models = flaky(script, fallback)
    llm.first_chunk_timeout = 0.05
    return llm, models


@pytest.mark.parametrize('stall', [HANG, [HANG], httpx.ReadTimeout('no response'), [httpx.ReadTimeout('no response')]])
def test_stalled_primary_model_falls_back_without_waiting_for_retries(stall):
    llm, models = stalling([stall, OK])
    assert collect(llm, lambda _: {}) == ['Yanıt.']
    assert models.models == ['test-model', 'backup-model'] and llm.waits == []


def test_stall_without_backup_model_is_a_clean_error():
    llm, models = stalling([HANG], fallback='')
    with pytest.raises(LLMError) as raised:
        collect(llm, lambda _: {})
    assert raised.value.code == 'provider_unavailable' and 'süresinde' in raised.value.message
    assert models.models == ['test-model']


def test_backup_model_stalling_too_reports_an_error_instead_of_hanging():
    llm, models = stalling([HANG, HANG])
    with pytest.raises(LLMError) as raised:
        collect(llm, lambda _: {})
    assert raised.value.code == 'provider_unavailable' and models.models == ['test-model', 'backup-model']


def test_timeout_after_text_was_sent_is_not_retried():
    llm, models = stalling([[chunk([types.Part(text='Yarım ')]), httpx.ReadTimeout('cut')], OK])
    with pytest.raises(LLMError):
        collect(llm, lambda _: {})
    assert models.models == ['test-model']


def test_slow_later_chunks_are_not_cut_by_the_first_chunk_deadline():
    async def slow():
        yield chunk([types.Part(text='İlk ')])
        await asyncio.sleep(0.15)  # ilk parça süresinden uzun
        yield chunk([types.Part(text='son.')], 'STOP')

    class Models:
        async def generate_content_stream(self, **_kwargs):
            return slow()
    llm, _ = stalling([])
    llm.client = SimpleNamespace(aio=SimpleNamespace(models=Models()))
    assert collect(llm, lambda _: {}) == ['İlk ', 'son.']


# --- Kota dolarsa (429) -------------------------------------------------------------

def test_quota_error_goes_straight_to_backup_model_without_waiting():
    llm, models = flaky([overloaded(429), OK])
    assert collect(llm, lambda _: {}) == ['Yanıt.']
    assert models.models == ['test-model', 'backup-model'] and llm.waits == []


def test_quota_error_without_backup_model_is_reported_as_quota():
    llm, models = flaky([overloaded(429)], fallback='')
    with pytest.raises(LLMError) as raised:
        collect(llm, lambda _: {})
    assert raised.value.code == 'quota_exceeded' and models.models == ['test-model']


def test_quota_error_on_both_models_is_reported_as_quota():
    llm, models = flaky([overloaded(429), overloaded(429)])
    with pytest.raises(LLMError) as raised:
        collect(llm, lambda _: {})
    assert raised.value.code == 'quota_exceeded' and models.models == ['test-model', 'backup-model']


def test_quota_error_in_a_later_tool_round_does_not_switch_models():
    tool_round = [chunk([tool_part('find_cases', {}, 'call-1')], 'STOP')]
    llm, models = flaky([tool_round, overloaded(429), OK])
    with pytest.raises(LLMError) as raised:
        collect(llm, lambda _: {'status': 'ok'})
    assert raised.value.code == 'quota_exceeded' and 'backup-model' not in models.models
