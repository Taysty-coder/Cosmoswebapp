"""Synthetic fixtures only: Future Lab arithmetic, API and ASTRA tool contracts.

No number in this file is a NASA result.
"""
import json

import numpy as np
import pytest
import xarray as xr
from fastapi.testclient import TestClient

from app.chat.models import ChatRequest
from app.chat.router import build_context
from app.chat.tools import ToolSession, tool_definitions
from app.climate.config import MODELS
from app.climate.findings import projection_findings
from app.climate.ingest import annual_mean_c, plan
from app.climate.service import catalog, load_config, projections, store
from app.config import Settings
from app.emissions.service import store as store_emissions
from app.llm.base import ToolCall
from app.main import create_app
from test_chat import FakeLLM, client_for, events

REFERENCE = range(1995, 2015)
# Model başına 2050 farkı (referans ortalaması model başına farklı: 10, 11, ...).
CHANGES = {'ACCESS-CM2': 1.0, 'GFDL-ESM4': 2.0, 'MIROC6': 4.0, 'MPI-ESM1-2-HR': 3.0, 'MRI-ESM2-0': 2.5}


def rows(models=MODELS, iso='TUR', skip_reference_year=None):
    output = []
    for index, model in enumerate(models):
        base = 10 + index
        for year in REFERENCE:
            if (model, year) != skip_reference_year:
                # Ortalaması tam `base` olan, yıldan yıla değişen seri.
                output.append((iso, model, 'historical', year, base + (0.5 if year % 2 else -0.5), 365, 'standard', 'x'))
        output.append((iso, model, 'ssp245', 2050, base + CHANGES[model], 365, 'standard', 'x'))
    return output


@pytest.fixture
def path(tmp_path):
    target = tmp_path / 'climate' / 'climate.sqlite'
    store(target, rows(), '{"files": 105}')
    return target


def point(result, year=2050, scenario='ssp245'):
    return next(p for p in result['countries'][0]['scenarios'][scenario] if p['year'] == year)


def test_median_and_range_use_each_models_own_reference(path):
    result = projections(path, ['TUR'], ['ssp245'])
    chosen = point(result)
    assert chosen['status'] == 'ok' and chosen['n_models'] == 5
    assert (chosen['median'], chosen['low'], chosen['high']) == pytest.approx((2.5, 1.0, 4.0))
    assert [m['mean_c'] for m in result['countries'][0]['reference_models']] == pytest.approx([10, 11, 12, 13, 14])
    historical = result['countries'][0]['historical']
    assert len(historical) == 20 and all(abs(p['median']) == pytest.approx(0.5) for p in historical)
    assert result['unit'] == '°C' and result['reference'] == {'start_year': 1995, 'end_year': 2014}


def test_missing_year_is_not_filled(path):
    missing = point(projections(path, ['TUR'], ['ssp245']), year=2060)
    assert missing['status'] == 'insufficient_data' and missing['median'] is None and missing['n_models'] == 0


def test_fewer_than_three_models_gives_no_result(tmp_path):
    target = tmp_path / 'climate.sqlite'
    store(target, rows(MODELS[:2]), '{}')
    result = projections(target, ['TUR'], ['ssp245'])
    assert point(result)['status'] == 'insufficient_data' and point(result)['n_models'] == 2
    assert result['countries'][0]['status'] == 'insufficient_data'


def test_model_with_incomplete_reference_is_excluded(tmp_path):
    target = tmp_path / 'climate.sqlite'
    store(target, rows(skip_reference_year=('MIROC6', 2003)), '{}')
    result = projections(target, ['TUR'], ['ssp245'])
    assert result['countries'][0]['excluded_models'] == ['MIROC6']
    assert point(result)['n_models'] == 4 and 'MIROC6' not in point(result)['models']
    assert point(result)['high'] == pytest.approx(3.0)


@pytest.mark.parametrize('countries,scenarios', [(['WORLD'], ['ssp245']), (['TUR', 'TUR'], ['ssp245']),
                                                 ([], ['ssp245']), (['TUR'], ['ssp585']), (['TUR'], [])])
def test_invalid_queries(path, countries, scenarios):
    with pytest.raises(ValueError):
        projections(path, countries, scenarios)


def test_notes_and_catalog_never_claim_national_average_or_forecast(path):
    result = projections(path, ['TUR'], ['ssp245'])
    text = ' '.join(result['notes'])
    assert 'ülke ortalaması değildir' in text and 'tahmin' in text
    assert 'ülke ortalaması değildir' in result['countries'][0]['box']['note']
    listing = catalog()
    assert [c['iso'] for c in listing['countries']] == ['TUR', 'CHN', 'EGY', 'USA']
    assert all('ülke ortalaması değildir' in c['box']['note'] for c in listing['countries'])


def test_annual_mean_is_latitude_weighted_and_celsius():
    dates = xr.date_range('2001-01-01', '2001-12-31', freq='D')
    values = np.empty((365, 2, 2))
    values[:, 0, :], values[:, 1, :] = 280.0, 290.0
    ds = xr.Dataset({'tas': (('time', 'lat', 'lon'), values)},
                    coords={'time': dates, 'lat': [0.0, 60.0], 'lon': [10.0, 10.25]})
    # cos(0)=1, cos(60°)=0.5 → (280 + 0.5×290) / 1.5
    assert annual_mean_c(ds) == pytest.approx((280 + 145) / 1.5 - 273.15)


def test_plan_requests_reference_and_scenario_years_and_reports_catalog_gaps():
    config = load_config()
    acceptance = {'inventories': [
        {'model': 'MIROC6', 'experiment': 'historical',
         'files': [{'year': y, 'path': f'h/{y}.nc'} for y in REFERENCE if y != 2000]},
        {'model': 'MIROC6', 'experiment': 'ssp245', 'files': [{'year': 2050, 'path': 's/2050.nc'}]}]}
    jobs = plan(acceptance, config)
    assert len(jobs) == (20 + len(config['scenario_years'])) * 4
    gaps = [j for j in jobs if j.get('error') == 'not_in_catalog']
    assert {(j['experiment'], j['year']) for j in gaps} == {('historical', 2000)} | {
        ('ssp245', y) for y in config['scenario_years'] if y != 2050}
    usa = next(j for j in jobs if j['iso'] == 'USA' and j['year'] == 2050)
    assert 'west=-100' in usa['url'] and 'time_start=2050-01-01' in usa['url'] and 'var=tas' in usa['url']


def test_findings_are_labelled_as_sample_box_projection(path):
    result = projections(path, ['TUR'], ['ssp245'])
    only = projection_findings(result, 'ssp245', 2050)
    assert [f['id'] for f in only] == ['projection:TUR:ssp245:2050']
    summary = only[0]['summary']
    assert '+2,50 °C' in summary and '+1,00 … +4,00 °C' in summary and '5 model' in summary
    assert 'ülke ortalaması değildir' in summary and 'gözlem veya tahmin değildir' in summary
    everything = projection_findings(result, 'ssp245')
    assert len(everything) == len(result['scenario_years'])
    assert 'sonuç üretilmedi' in everything[0]['summary'] and everything[0]['status'] == 'insufficient_data'
    with pytest.raises(ValueError):
        projection_findings(result, 'ssp245', 2051)


def test_api(tmp_path):
    with TestClient(create_app(settings=Settings(), data_dir=tmp_path)) as client:
        body = {'countries': ['TUR'], 'scenarios': ['ssp245']}
        assert client.get('/api/future/countries').json()['unit'] == '°C'
        assert client.post('/api/future/projections', json=body).status_code == 503
        store(tmp_path / 'climate' / 'climate.sqlite', rows(), '{}')
        response = client.post('/api/future/projections', json=body)
        assert response.status_code == 200
        assert point(response.json())['median'] == pytest.approx(2.5)
        for bad in ({**body, 'countries': ['TUR', 'TUR']}, {**body, 'scenarios': ['ssp585']},
                    {**body, 'year': 2050}, {'countries': ['TUR']}):
            assert client.post('/api/future/projections', json=bad).status_code == 422


ARGS = {'countries': ['TUR'], 'scenario': 'ssp245', 'year': 2050}


def test_astra_tool_cites_nex_source_and_rejects_bad_input(path):
    session = ToolSession(path.parent.parent)
    result = session.handle(ToolCall('get_projection', ARGS))
    assert result['status'] == 'ok' and 'reminder' not in result
    assert [f['id'] for f in result['findings']] == ['projection:TUR:ssp245:2050']
    assert [s['kind'] for s in session.sources()] == ['nex'] and session.commands == []
    assert len(session.handle(ToolCall('get_projection', {**ARGS, 'year': None}))['findings']) == 8
    for changes in ({'year': 2051}, {'scenario': 'ssp585'}, {'countries': ['WORLD']}, {'countries': []}):
        assert session.handle(ToolCall('get_projection', {**ARGS, **changes}))['status'] == 'rejected'
    empty = ToolSession(path.parent)
    assert empty.handle(ToolCall('get_projection', ARGS))['status'] == 'error' and not empty.findings


def test_chat_context_and_evidence_roundtrip(path):
    data_dir = path.parent.parent
    body = {'message': 'Bu grafiği yorumla.', 'context': {'activeView': 'future', 'future': ARGS}}
    context = build_context(ChatRequest.model_validate(body), ToolSession(data_dir))
    assert context['UI_CONTEXT']['future'] == ARGS
    with client_for(FakeLLM(calls=[ToolCall('get_projection', ARGS)]), data_dir=data_dir) as client:
        payload = events(client.post('/api/chat', json=body))
        assert payload[-1]['sources'][0]['kind'] == 'nex'
        assert [f['kind'] for f in payload[-2]['findings']] == ['projection']


def test_reduction_scenario_tool(tmp_path):
    """Faz 4 eksiği: ASTRA azaltım senaryosunu araçla alır, kendisi hesaplamaz."""
    store_emissions(tmp_path / 'emissions' / 'emissions.sqlite', [('TUR', 2020, 200, 4), ('EGY', 2020, None, None)], '{}')
    session = ToolSession(tmp_path)
    result = session.handle(ToolCall('reduction_scenario', {'countries': ['TUR', 'EGY'], 'year': 2020, 'metric': 'co2'}))
    assert result['status'] == 'ok' and result['percents'] == [10, 20, 30] and 'reminder' not in result
    turkey, egypt = result['findings']
    assert turkey['id'] == 'reduction:TUR:co2:2020'
    assert '%10 azaltım: azaltılan 20,000, kalan 180,000 milyon ton CO₂' in turkey['summary']
    assert '%30 azaltım: azaltılan 60,000, kalan 140,000' in turkey['summary']
    assert 'sıcaklık etkisi hesaplanmaz' in turkey['summary']
    assert egypt['status'] == 'insufficient_data' and 'senaryo üretilmedi' in egypt['summary']
    assert [s['kind'] for s in session.sources()] == ['owid']
    for bad in ({'countries': ['TUR'], 'year': 2020, 'metric': 'co2', 'percent': 50},
                {'countries': ['TUR'], 'year': 1990, 'metric': 'co2'}, {'countries': ['TUR', 'TUR'], 'year': 2020}):
        assert session.handle(ToolCall('reduction_scenario', bad))['status'] == 'rejected'
    assert ToolSession(tmp_path / 'none').handle(ToolCall('reduction_scenario', {'countries': ['TUR'], 'year': 2020}))['status'] == 'error'


def test_new_tools_are_declared():
    names = {tool['name'] for tool in tool_definitions(['a'])}
    assert {'reduction_scenario', 'get_projection'} <= names
    assert json.dumps(tool_definitions(['a']))  # JSON-serialisable schemas
