"""Synthetic inputs only for tests; application data is downloaded from OWID."""
import csv
import io
import pytest
from fastapi.testclient import TestClient
from app.config import Settings
from app.main import create_app
from app.emissions.service import COUNTRIES, UNITS, analyze, parse, store


def csv_bytes(columns, rows):
    stream = io.StringIO()
    writer = csv.writer(stream)
    writer.writerow(columns)
    writer.writerows(rows)
    return stream.getvalue().encode()


def book(unit=None):
    return csv_bytes(['column', 'unit', 'description'], [
        ['co2', unit or UNITS['co2'], 'Annual CO2 excluding land-use change'],
        ['co2_per_capita', UNITS['co2_per_capita'], 'Fossil fuels, not land-use change']])


def source(extra=()):
    return csv_bytes(['iso_code', 'country', 'year', 'co2', 'co2_per_capita'],
                     [[iso, name, 2001, 100, 5] for iso, name in COUNTRIES.items()] + list(extra))


def test_accepts_countries_and_preserves_missing():
    rows = parse(source([['TUR', 'Turkey', 2002, '', '']]), book())
    assert ('TUR', 2002, None, None) in rows
    assert len(rows) == 5


def test_wrong_unit_and_definition_are_rejected():
    with pytest.raises(ValueError):
        parse(source(), book('tonnes'))
    with pytest.raises(ValueError):
        parse(source(), book().replace(b'excluding', b'including'))


@pytest.mark.parametrize('value', ['nan', 'inf', '-1'])
def test_invalid_values(value):
    with pytest.raises(ValueError):
        parse(source([['TUR', 'Turkey', 2002, value, 5]]), book())


def test_duplicates():
    with pytest.raises(ValueError):
        parse(source([['TUR', 'Turkey', 2001, 100, 5]]), book())


def test_changes_missing_years_and_zero_baseline(tmp_path):
    path = tmp_path / 'emissions.sqlite'
    store(path, [('TUR', 2000, 80, 4), ('TUR', 2001, 100, 5), ('TUR', 2002, 120, 6),
                 ('EGY', 2001, 0, 0), ('EGY', 2002, 10, 1)], '{}')
    result = analyze(path, ['TUR', 'EGY'], 2001, 2002)
    assert result['countries'][0]['period_change_pct'] == 20
    assert result['countries'][0]['points'][0]['annual_change_pct'] == 25
    assert result['countries'][1]['period_change_pct'] is None
    assert result['countries'][1]['period_change_reason'] == 'zero_baseline'
    missing = analyze(path, ['TUR'], 2001, 2003)['countries'][0]
    assert missing['period_change_pct'] is None
    assert missing['missing_years'] == [2003]
    assert analyze(path, ['TUR'], 2001, 2002, 'co2_per_capita')['countries'][0]['points'][0]['value'] == 5


def test_api(tmp_path):
    with TestClient(create_app(settings=Settings(), data_dir=tmp_path)) as client:
        assert len(client.get('/api/emissions/countries').json()) == 4
        assert client.post('/api/emissions/comparisons', json={'countries': ['TUR']}).status_code == 503
        assert client.post('/api/emissions/comparisons', json={'countries': ['WORLD']}).status_code == 422
        store(tmp_path / 'emissions' / 'emissions.sqlite', [('TUR', 2001, 10, 1), ('TUR', 2002, 20, 2)], '{}')
        payload = {'countries': ['TUR'], 'start_year': 2001, 'end_year': 2002}
        response = client.post('/api/emissions/comparisons', json=payload)
        assert response.status_code == 200
        assert response.json()['countries'][0]['period_change_pct'] == 100
        assert client.post('/api/emissions/comparisons', json={**payload, 'end_year': 2000}).status_code == 422
        assert client.post('/api/emissions/comparisons', json={**payload, 'countries': ['TUR', 'TUR']}).status_code == 422
