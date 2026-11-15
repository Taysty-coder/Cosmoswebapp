"""Synthetic fixtures exercise CO2 tools and chat contracts, not public data."""
import json
import pytest
from app.chat.tools import ToolSession
from app.chat.models import ChatRequest
from app.chat.router import build_context
from app.emissions.service import store
from app.llm.base import ToolCall
from test_chat import FakeLLM, client_for, events


@pytest.fixture
def co2_data(tmp_path):
    store(tmp_path/'emissions'/'emissions.sqlite', [
        ('TUR',2001,100,5),('TUR',2002,120,6),('TUR',2003,130,6.5),
        ('USA',2001,200,10),('USA',2002,180,9),('USA',2003,170,8.5)], '{}')
    return tmp_path


ARGS = {'countries': ['TUR','USA'], 'start_year': 2001, 'end_year': 2003, 'focus_year': 2002, 'metric': 'co2'}


def test_tool_uses_focus_year_and_keeps_owid_separate(co2_data):
    session = ToolSession(co2_data)
    result = session.handle(ToolCall('compare_emissions', ARGS))
    assert result['status'] == 'ok' and len(result['findings']) == 3
    summaries = ' '.join(f['summary'] for f in result['findings'])
    assert '120,000' in summaries and '+20,00' in summaries and '+30,00' in summaries
    assert '−60,000' in summaries  # 2002 cross-country difference, not 2003
    assert [s['kind'] for s in session.sources()] == ['owid']
    assert session.commands == [] and 'reminder' not in result
    per_capita = session.handle(ToolCall('compare_emissions', {**ARGS, 'metric':'co2_per_capita'}))
    assert '6,000 ton CO₂/kişi' in per_capita['findings'][0]['summary']


@pytest.mark.parametrize('changes', [
    {'countries':['WORLD']}, {'countries':['TUR','TUR']}, {'end_year':2001},
    {'focus_year':2004}, {'metric':'co2_including_luc'}, {'start_year':1990}])
def test_rejects_invalid_queries(co2_data, changes):
    session = ToolSession(co2_data)
    assert session.handle(ToolCall('compare_emissions', {**ARGS, **changes}))['status'] == 'rejected'
    assert not session.findings and not session.sources()


def test_missing_database_has_no_findings(tmp_path):
    session = ToolSession(tmp_path)
    assert session.handle(ToolCall('compare_emissions', ARGS))['status'] == 'error'
    assert not session.findings


def test_co2_chat_context_and_evidence_roundtrip(co2_data):
    body = {'message':'Bu ülkeleri karşılaştır.', 'context':{'activeView':'emissions','emissions':ARGS}}
    context = build_context(ChatRequest.model_validate(body), ToolSession(co2_data))
    assert context['UI_CONTEXT']['emissions'] == ARGS
    llm = FakeLLM(calls=[ToolCall('compare_emissions', ARGS)])
    with client_for(llm, data_dir=co2_data) as client:
        response = client.post('/api/chat',json=body)
        payload = events(response)
        assert response.status_code == 200
        assert payload[-1]['sources'][0]['kind'] == 'owid'
        assert len(payload[-2]['findings']) == 3
        assert all(f['kind']=='emissions' for f in payload[-2]['findings'])
        assert '2002' in json.dumps(payload[-2])
