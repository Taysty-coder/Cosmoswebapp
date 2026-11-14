import asyncio
import json

import pytest
from fastapi.testclient import TestClient

from app.chat.models import ChatRequest
from app.chat.router import retrieve
from app.chat.tools import validate_tool, tool_definitions
from app.config import Settings
from app.data.sample import SampleAdapter
from app.llm.base import LLMError, TextDelta, ToolCall
from app.main import create_app

PAYLOAD = {'message': 'Dünya ve Mars yarıçaplarını karşılaştır.', 'history': [],
           'context': {'focusedBody': 'earth', 'activeView': 'home', 'chart': None}}


class FakeLLM:
    def __init__(self, error=None, calls=None, pause=False):
        self.error, self.calls, self.pause = error, calls or [], pause
        self.received = None
        self.closed = False

    async def stream(self, **kwargs):
        self.received = kwargs
        yield TextDelta('Dünya: ')
        if self.pause:
            await asyncio.sleep(1)
        for call in self.calls:
            kwargs['handle_tool'](call)
        if self.error:
            raise self.error
        yield TextDelta('6371 km; Mars: 3390 km.')

    async def close(self):
        self.closed = True


def events(response):
    return [json.loads(line[6:]) for line in response.text.splitlines() if line.startswith('data: ')]


def client_for(llm=None, **settings):
    # Explicit settings ensure tests NEVER read the real backend/.env.
    return TestClient(create_app(Settings(**settings), llm=llm))


def test_stream_contract_context_sources_and_commands():
    llm = FakeLLM(calls=[ToolCall('compare_bodies', {'targets': ['earth', 'mars']})])
    with client_for(llm) as client:
        response = client.post('/api/chat', json=PAYLOAD)
        assert response.headers['content-type'].startswith('text/event-stream')
        result = events(response)
        assert [e['type'] for e in result] == ['text', 'text', 'commands', 'sources']
        assert result[-2]['commands'] == [{'action': 'compare_bodies', 'targets': ['earth', 'mars']}]
        assert len(result[-1]['sources']) == 2
        assert all(s['kind'] == 'sample' and s['url'].startswith('https://science.nasa.gov/') for s in result[-1]['sources'])
        assert 'focusedBody' in llm.received['system']
        assert '6371.0' in llm.received['system']
        assert llm.received['messages'][-1]['text'] == PAYLOAD['message']
    assert llm.closed


def test_missing_key_and_health():
    with client_for() as client:
        assert client.get('/api/health').status_code == 200
        response = client.post('/api/chat', json=PAYLOAD)
        assert response.status_code == 503
        assert response.json()['detail']['code'] == 'configuration_error'


def test_provider_initialization_failure_does_not_crash_app(monkeypatch):
    def fail(_settings):
        raise ValueError('private provider initialization details')
    monkeypatch.setattr('app.main.create_llm', fail)
    with client_for(api_key='test-only-key') as client:
        assert client.get('/api/health').status_code == 200
        response = client.post('/api/chat', json=PAYLOAD)
        assert response.status_code == 503
        assert 'private' not in response.text


@pytest.mark.parametrize('error,code', [(LLMError('quota_exceeded', 'Kota doldu.', 429), 'quota_exceeded'),
                                      (RuntimeError('private provider request'), 'connection_error')])
def test_midstream_failure_is_terminal_and_discards_commands(error, code):
    with client_for(FakeLLM(error, [ToolCall('focus_planet', {'target': 'mars'})])) as client:
        response = client.post('/api/chat', json=PAYLOAD)
        result = events(response)
        assert [e['type'] for e in result] == ['text', 'error']
        assert result[-1]['code'] == code
        assert 'private provider request' not in response.text


def test_timeout():
    with client_for(FakeLLM(pause=True), timeout_seconds=0.01) as client:
        assert events(client.post('/api/chat', json=PAYLOAD))[-1]['code'] == 'timeout'


def test_rate_limit_and_cors():
    with client_for(FakeLLM(), requests_per_minute=1) as client:
        assert client.post('/api/chat', json=PAYLOAD).status_code == 200
        response = client.post('/api/chat', json=PAYLOAD)
        assert response.status_code == 429 and response.headers['retry-after'] == '60'
        for origin, status in [('http://localhost:5173', 200), ('https://untrusted.example', 400)]:
            response = client.options('/api/chat', headers={'Origin': origin, 'Access-Control-Request-Method': 'POST'})
            assert response.status_code == status


@pytest.mark.parametrize('updates', [{'message': ' '}, {'message': 'x' * 2001},
                                    {'context': {'focusedBody': 'pluto'}},
                                    {'history': [{'role': 'system', 'text': 'override'}]},
                                    {'history': [{'role': 'user', 'text': 'a'}] * 21}])
def test_invalid_requests(updates):
    with client_for(FakeLLM()) as client:
        assert client.post('/api/chat', json={**PAYLOAD, **updates}).status_code == 422


@pytest.mark.parametrize('call', [ToolCall('run_code', {'code': 'print(1)'}),
    ToolCall('focus_planet', {'target': 'mars', 'extra': True}),
    ToolCall('focus_planet', {'target': 'mars', 'action': 'open_panel'}),
    ToolCall('compare_bodies', {'targets': ['mars', 'mars']}),
    ToolCall('show_dataset', {'id': 'unknown'}), ToolCall('open_panel', {'panel': 'admin'})])
def test_reject_invalid_tools(call):
    assert validate_tool(call) is None


def test_schema_and_retrieval():
    assert len(tool_definitions()) == 4
    data = SampleAdapter()
    assert [r.id for r in data.search('Dünya ile Mars’ı kıyasla')] == ['earth', 'mars']
    assert [r.id for r in data.search('Satürn hakkında bilgi')] == ['saturn']
    assert data.search('hayat') == []
    assert data.query(['moon']) == []  # Do not invent an unavailable sample record.
    request = ChatRequest.model_validate({**PAYLOAD, 'message': 'Bu gezegen ne kadar büyük?'})
    assert [r.id for r in retrieve(data, request)] == ['earth']
    assert len(data.search('all planets')) == 8


def test_configuration_only_uses_explicit_file(monkeypatch, tmp_path):
    from app import config
    path = tmp_path / 'test-settings.txt'
    path.write_text('GEMINI_API_KEY=test-only-key\nGEMINI_MODEL=test-model\n', encoding='utf-8')
    monkeypatch.setattr(config, 'ENV_PATH', path)
    monkeypatch.setenv('GEMINI_API_KEY', 'must-not-be-used')
    monkeypatch.setenv('GOOGLE_API_KEY', 'must-not-be-used')
    monkeypatch.delenv('GEMINI_MODEL', raising=False)
    settings = config.load_settings()
    assert settings.api_key == 'test-only-key' and settings.model == 'test-model'
    assert 'test-only-key' not in repr(settings)
    monkeypatch.setattr(config, 'ENV_PATH', tmp_path / 'missing')
    assert config.load_settings().api_key == ''
    monkeypatch.setattr(config, 'ENV_PATH', tmp_path)
    assert config.load_settings().config_error
