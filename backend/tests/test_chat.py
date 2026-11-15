import asyncio
import json

import pytest
from fastapi.testclient import TestClient

from app.chat.tools import ToolSession, tool_definitions
from app.config import Settings
from app.data.sample import SampleAdapter
from app.data.store import DB_NAME, write_rows
from app.llm.base import LLMError, TextDelta, ToolCall
from app.main import create_app
from test_analysis import SITES, site_rows

A, B = SITES[0]['id'], SITES[1]['id']
PAYLOAD = {'message': 'Bu alanda sıcaklık nasıl değişti?', 'history': [],
           'context': {'focusedBody': 'earth', 'activeView': 'data', 'chart': None, 'site': A, 'variable': 'T2M'}}


@pytest.fixture
def table(tmp_path):
    rows = [row for site in SITES[:2] for series in site_rows(site['id']).values() for row in series]
    write_rows(tmp_path / DB_NAME, rows)
    return tmp_path


class FakeLLM:
    def __init__(self, error=None, calls=None, pause=False):
        self.error, self.calls, self.pause = error, calls or [], pause
        self.received = None
        self.tool_results = []
        self.closed = False

    async def stream(self, **kwargs):
        self.received = kwargs
        yield TextDelta('Dünya: ')
        if self.pause:
            await asyncio.sleep(1)
        for call in self.calls:
            self.tool_results.append(kwargs['handle_tool'](call))
        if self.error:
            raise self.error
        yield TextDelta('eğilim hesaplandı.')

    async def close(self):
        self.closed = True


def events(response):
    return [json.loads(line[6:]) for line in response.text.splitlines() if line.startswith('data: ')]


def client_for(llm=None, data_dir=None, **settings):
    # Explicit settings ensure tests NEVER read the real backend/.env.
    return TestClient(create_app(Settings(**settings), llm=llm, data_dir=data_dir))


def test_stream_contract_runs_tools_and_sends_commands_findings_sources(table):
    llm = FakeLLM(calls=[ToolCall('get_site_analysis', {'site': A}),
                         ToolCall('suggest_analysis', {'site': A, 'compare_site': B})])
    with client_for(llm, data_dir=table) as client:
        response = client.post('/api/chat', json=PAYLOAD)
        assert response.headers['content-type'].startswith('text/event-stream')
        result = events(response)
        assert [e['type'] for e in result] == ['text', 'text', 'commands', 'findings', 'sources']
        commands, findings, sources = result[2]['commands'], result[3]['findings'], result[4]['sources']
        assert [(c['action'], c['site'], c['compareSite']) for c in commands] == [('show_analysis', A, B)]
        # Bulgular aracın hesabından gelir: modele giden sayılarla arayüze giden özet aynıdır.
        computed = {f['id']: f for f in llm.tool_results[0]['findings']}
        assert {f['id'] for f in findings} == set(computed) and len(findings) == 10
        assert all(set(f) == {'id', 'kind', 'title', 'summary'} and f['summary'] == computed[f['id']]['summary']
                   for f in findings)
        assert [s['kind'] for s in sources] == ['nasa', 'nasa'] and all(s['url'].startswith('https://') for s in sources)
        system = llm.received['system']
        assert f'"site": "{A}"' in system and 'STUDY_SITES' in system and SITES[1]['name'] in system
        assert 'focusedBody' not in system and computed[f'trend:{A}:T2M']['summary'] not in system
        assert llm.received['messages'][-1]['text'] == PAYLOAD['message']
        assert len(llm.received['tools']) == 5
    assert llm.closed


def test_answer_without_tools_has_no_findings_or_data_sources(table):
    with client_for(FakeLLM(), data_dir=table) as client:
        result = events(client.post('/api/chat', json=PAYLOAD))
    assert [e['type'] for e in result] == ['text', 'text', 'commands', 'findings', 'sources']
    assert result[2]['commands'] == [] and result[3]['findings'] == [] and result[4]['sources'] == []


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
    with client_for(FakeLLM(error, [ToolCall('suggest_analysis', {'site': A})])) as client:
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


@pytest.mark.parametrize('context', [{'site': 'DROP TABLE'}, {'variable': 'LST'}, {'compareSite': '../x'},
                                     {'analysis': {'findingIds': ['a b'], 'periodStart': 2001, 'periodEnd': 2025,
                                                   'referenceStart': 2001, 'referenceEnd': 2020}}])
def test_invalid_analysis_context_is_rejected(context):
    with client_for(FakeLLM()) as client:
        assert client.post('/api/chat', json={**PAYLOAD, 'context': context}).status_code == 422


def test_rejected_tool_leaves_no_command(table):
    session = ToolSession(table)
    assert session.handle(ToolCall('focus_planet', {'target': 'mars'}))['status'] == 'rejected'
    assert session.handle(ToolCall('run_code', {'code': 'print(1)'}))['status'] == 'rejected'
    assert session.commands == [] and len(tool_definitions()) == 5


def test_sample_adapter_still_serves_planet_records():
    data = SampleAdapter()
    assert [r.id for r in data.search('Dünya ile Mars hakkında')] == ['earth', 'mars']
    assert data.query(['moon']) == []  # Do not invent an unavailable sample record.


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
