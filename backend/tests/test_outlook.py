"""Synthetic scientific controls; these values are not application observations."""
from copy import deepcopy

import pytest

from app.analysis.outlook import temperature_outlook
from app.analysis.service import analyze_site
from app.chat.findings import outlook_finding, recent_vegetation_finding
from app.chat.models import ChatRequest, Finding
from app.chat.router import build_context
from app.chat.tools import ToolSession
from app.data.store import DB_NAME, write_rows
from app.llm.base import ToolCall
from test_analysis import CONFIG, INFO, SITES, analysis_for, rows_for, site_rows
from test_chat import FakeLLM, client_for, events

A = SITES[0]['id']


@pytest.mark.parametrize('warming', [0.05, -0.05])
def test_continuation_is_a_signed_difference_with_existing_slope_uncertainty(warming):
    analysis = analysis_for(0, warming)
    before = deepcopy(analysis)
    result = temperature_outlook(analysis, 2030)
    trend = analysis['variables']['T2M']['trend']
    assert result['status'] == 'ok'
    assert result['change'] == pytest.approx(trend['slope_per_decade'] / 2, abs=1e-5)
    assert result['low'] == pytest.approx(trend['ci_low'] / 2, abs=1e-5)
    assert result['high'] == pytest.approx(trend['ci_high'] / 2, abs=1e-5)
    assert result['low'] <= result['change'] <= result['high']
    assert result['anchor_year'] == 2025 and result['horizon_years'] == 5
    assert result['confidence'] == trend['confidence']
    assert 'gelecek gözlem/tahmin aralığı değildir' in result['interval_note']
    assert analysis == before


@pytest.mark.parametrize('year', [2025, 2020, 2031, 2100])
def test_horizon_is_bounded_without_silently_clipping(year):
    with pytest.raises(ValueError):
        temperature_outlook(analysis_for(), year)


@pytest.mark.parametrize('variable', ['NDVI', 'PRECTOTCORR'])
def test_unvalidated_variables_do_not_receive_numeric_future_values(variable):
    result = temperature_outlook(analysis_for(), 2030, variable)
    assert result['status'] == 'insufficient_data'
    assert result['reason'] == 'unsupported_outlook'
    assert not {'change', 'low', 'high'} & result.keys()


def test_weak_or_stale_trend_does_not_create_a_scenario():
    weak = analysis_for(0, 0)
    assert temperature_outlook(weak, 2030)['reason'] == 'trend_not_established'
    stale = analysis_for()
    stale['variables']['T2M']['trend']['period']['end_year'] = 2024
    assert temperature_outlook(stale, 2030)['reason'] == 'stale_anchor'
    missing = analyze_site(SITES[0], {}, CONFIG, INFO)
    assert temperature_outlook(missing, 2030)['reason'] == 'trend_unavailable'


def test_ndvi_recent_observations_survive_missing_long_term_reference_and_quality_gaps():
    rows = site_rows(A)
    values = {(y, m): 0.3 + m * .01 + (y - 2019) * .004
              for y in range(2019, 2026) for m in range(1, 13)
              if (y, m) not in {(2020, 12), (2022, 3), (2022, 10)}}
    rows['NDVI'] = rows_for(A, 'NDVI', values)
    analysis = analyze_site(SITES[0], rows, CONFIG, INFO)
    item = analysis['variables']['NDVI']
    assert item['trend']['status'] == 'insufficient_data'
    finding = recent_vegetation_finding(analysis['site'], item)
    assert finding['status'] == 'ok' and finding['kind'] == 'observation'
    assert '2019–2025' in finding['summary'] and '84 ayın 81' in finding['summary']
    assert '3 ay boş' in finding['summary'] and '+0,00400 NDVI/yıl' in finding['summary']
    assert 'betimleyicidir' in finding['summary'] and 'bitki örtüsü yüzdesi değildir' in finding['summary']
    assert recent_vegetation_finding(SITES[0], {'coverage': {}, 'trend': {}}) is None


def test_outlook_tool_and_sse_publish_python_evidence_with_historical_anchor(tmp_path):
    write_rows(tmp_path / DB_NAME, [row for series in site_rows(A).values() for row in series])
    call = ToolCall('get_site_outlook', {'site': A, 'variable': 'T2M', 'target_year': 2030})
    session = ToolSession(tmp_path)
    result = session.handle(call)
    assert result['status'] == 'ok' and result['outlook']['status'] == 'ok'
    finding = next(f for f in result['findings'] if f['kind'] == 'outlook')
    assert finding['id'] == f'outlook:{A}:T2M:2030'
    assert '2025 yılının eğilim düzeyine göre 2030' in finding['summary']
    assert 'Mutlak sıcaklık' in finding['summary']
    assert f'trend:{A}:T2M' in {f['id'] for f in result['findings']}
    for public in session.public_findings():
        Finding.model_validate(public)
    with client_for(FakeLLM(calls=[call]), data_dir=tmp_path) as client:
        payload = events(client.post('/api/chat', json={
            'message': 'Bu alanda mevcut sıcaklık eğilimi sürerse ne olur?',
            'context': {'activeView': 'data', 'site': A, 'variable': 'T2M'}}))
    final = next(e for e in payload if e['type'] == 'findings')['findings']
    assert next(f for f in final if f['kind'] == 'outlook')['summary'] == finding['summary']


@pytest.mark.parametrize('args', [
    {'site': A, 'target_year': 2050}, {'site': A, 'target_year': 2025},
    {'site': A, 'target_year': '2030'}, {'site': 'unknown', 'target_year': 2030},
    {'site': A, 'target_year': 2030, 'variable': 'LST'},
])
def test_invalid_outlook_requests_do_not_read_data_or_create_findings(tmp_path, args):
    session = ToolSession(tmp_path)
    assert session.handle(ToolCall('get_site_outlook', args))['status'] == 'rejected'
    assert not session.findings and not session.used_data


def test_context_advertises_actual_prepared_years_and_separate_model_capabilities(tmp_path):
    context = build_context(ChatRequest(message='Gelecekte nasıl değişebilir?'), ToolSession(tmp_path))
    capabilities = context['CAPABILITIES']
    assert capabilities['site_outlook']['numeric_variables'] == ['T2M']
    assert capabilities['site_outlook']['target_year_max'] == 2030
    assert capabilities['climate_projection']['prepared_years'][0] == 2030
    assert capabilities['climate_projection']['national_average'] is False
    assert 'Ankara' in capabilities['climate_projection']['sample_boxes']['TUR']
    assert capabilities['future_emissions_model'] is False
