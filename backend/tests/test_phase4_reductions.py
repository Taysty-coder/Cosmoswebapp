"""Synthetic fixtures only; the reduction scenario is arithmetic on a stored year."""
import pytest
from fastapi.testclient import TestClient
from app.config import Settings
from app.main import create_app
from app.emissions.service import REDUCTION_PERCENTS, reductions, store


@pytest.fixture
def path(tmp_path):
    target = tmp_path / 'emissions' / 'emissions.sqlite'
    store(target, [('TUR', 2001, 200, 4), ('TUR', 2002, None, None), ('EGY', 2001, 0, 0)], '{}')
    return target


def test_fixed_percents_reduced_and_remaining(path):
    result = reductions(path, ['TUR'], 2001)
    assert result['percents'] == [10, 20, 30] == list(REDUCTION_PERCENTS)
    assert [(s['percent'], s['reduced'], s['remaining']) for s in result['countries'][0]['scenarios']] == [
        (10, 20, 180), (20, 40, 160), (30, 60, 140)]
    per_capita = reductions(path, ['TUR'], 2001, 'co2_per_capita')['countries'][0]
    assert per_capita['scenarios'][2]['remaining'] == pytest.approx(2.8)
    assert all(s['reduced'] + s['remaining'] == pytest.approx(4) for s in per_capita['scenarios'])


def test_missing_year_produces_no_scenario_and_zero_stays_zero(path):
    for year in (2002, 2003):  # stored NULL and absent row
        country = reductions(path, ['TUR'], year)['countries'][0]
        assert country['status'] == 'insufficient_data' and country['value'] is None and country['scenarios'] == []
    zero = reductions(path, ['EGY'], 2001)['countries'][0]
    assert zero['status'] == 'ok' and all(s['reduced'] == 0 == s['remaining'] for s in zero['scenarios'])


def test_no_temperature_claim(path):
    result = reductions(path, ['TUR'], 2001)
    assert any('Sıcaklık' in note for note in result['notes'])
    assert 'temperature' not in result and 'warming' not in result


@pytest.mark.parametrize('args', [(['WORLD'], 2001, 'co2'), (['TUR', 'TUR'], 2001, 'co2'),
                                  ([], 2001, 'co2'), (['TUR'], 1500, 'co2'), (['TUR'], 2001, 'co2e')])
def test_invalid_queries(path, args):
    with pytest.raises(ValueError):
        reductions(path, *args)


def test_api(tmp_path):
    with TestClient(create_app(settings=Settings(), data_dir=tmp_path)) as client:
        body = {'countries': ['TUR'], 'year': 2001}
        assert client.post('/api/emissions/reductions', json=body).status_code == 503
        store(tmp_path / 'emissions' / 'emissions.sqlite', [('TUR', 2001, 200, 4)], '{}')
        response = client.post('/api/emissions/reductions', json=body)
        assert response.status_code == 200
        assert response.json()['countries'][0]['scenarios'][0] == {'percent': 10, 'reduced': 20, 'remaining': 180}
        assert client.post('/api/emissions/reductions', json={**body, 'countries': ['TUR', 'TUR']}).status_code == 422
        assert client.post('/api/emissions/reductions', json={**body, 'percent': 50}).status_code == 422
        assert client.post('/api/emissions/reductions', json={'countries': ['TUR']}).status_code == 422
