"""Faz 3 veri temeli testleri. Ağa çıkmaz: yanıtlar tests/fixtures altındaki örnek dosyalardan gelir."""
import json
from dataclasses import replace
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.data.fetch import run
from app.data.sources.base import RawStore, Row, SourceError, load_config, load_sites
from app.data.sources.modis import ModisSource, parse_modis_date
from app.data.sources.power import PowerSource
from app.data.store import dedupe, read_rows, write_rows
from app.main import create_app

FIXTURES = Path(__file__).parent / 'fixtures'
# Kimlik sites.json'dan gelir (alan listesi değişebilir); koordinatlar örnek yanıt dosyalarıyla eşleşir.
SITE = {'id': load_sites()[0]['id'], 'name': 'Örnek alan', 'latitude': 37.57, 'longitude': 32.78, 'description': ''}
CONFIG = load_config()


def fixture(name: str) -> bytes:
    return (FIXTURES / name).read_bytes()


def client_for(handler) -> httpx.Client:
    return httpx.Client(transport=httpx.MockTransport(handler))


def power(tmp_path, handler, **kwargs) -> PowerSource:
    return PowerSource(CONFIG['power'], RawStore(tmp_path / 'raw'), client_for(handler),
                       sleep=lambda _seconds: None, **kwargs)


def modis(tmp_path, handler, **kwargs) -> ModisSource:
    return ModisSource(CONFIG['modis'], RawStore(tmp_path / 'raw'), client_for(handler),
                       sleep=lambda _seconds: None, **kwargs)


def power_ok(_request):
    return httpx.Response(200, content=fixture('power_monthly.json'))


def modis_ok(request):
    name = 'modis_dates.json' if request.url.path.endswith('/dates') else 'modis_subset.json'
    return httpx.Response(200, content=fixture(name))


def power_rows(tmp_path):
    source = power(tmp_path, power_ok)
    return source.clean(SITE, source.download(SITE, 2020, 2021).payloads, 2020, 2021)


# --- POWER -----------------------------------------------------------------

def test_modis_short_period_keeps_original_cache_boundaries(tmp_path):
    requested = []
    def handler(request):
        requested.append(request)
        return modis_ok(request)
    cfg = {**CONFIG['modis'], 'max_dates_per_request': 2,
           'period': {'start_year': 2020, 'end_year': 2020}}
    source = ModisSource(cfg, RawStore(tmp_path / 'raw'), client_for(handler))
    source.download(SITE, 2019, 2020)
    subsets = [(r.url.params['startDate'], r.url.params['endDate'])
               for r in requested if r.url.path.endswith('/subset')]
    assert ('A2019353', 'A2020001') in subsets  # preserve the original boundary
    cleaned = source.clean(SITE, [json.loads(fixture('modis_subset.json'))], 2019, 2020)
    assert all(r.year == 2020 for r in cleaned.rows)


def test_power_missing_value_becomes_null_not_zero(tmp_path):
    rows = {(r.variable, r.year, r.month): r for r in power_rows(tmp_path).rows}
    missing = rows[('T2M', 2021, 2)]
    assert missing.value is None and missing.flag == 'missing'
    assert rows[('T2M', 2020, 1)].value == -2.39
    assert all(r.value != -999 for r in rows.values())


def test_power_annual_key_is_not_a_monthly_observation(tmp_path):
    result = power_rows(tmp_path)
    assert len(result.rows) == 48  # 2 parametre × 2 yıl × 12 ay; YYYY13 yok
    assert {r.month for r in result.rows} == set(range(1, 13))
    assert result.details['annual_keys_skipped'] == 4
    assert 12.11 not in [r.value for r in result.rows]


def test_power_units_recorded_from_response(tmp_path):
    units = {r.variable: r.unit for r in power_rows(tmp_path).rows}
    assert units == {'T2M': 'C', 'PRECTOTCORR': 'mm/day'}


def test_power_unexpected_unit_is_rejected(tmp_path):
    payload = json.loads(fixture('power_monthly.json'))
    payload['parameters']['PRECTOTCORR']['units'] = 'mm/month'
    source = power(tmp_path, lambda _r: httpx.Response(200, json=payload))
    result = source.download(SITE, 2020, 2021)
    assert result.payloads == [] and 'birimi' in result.failures[0]['error']
    assert not (tmp_path / 'raw').exists()


# --- Hatalı API yanıtı -------------------------------------------------------

@pytest.mark.parametrize('response', [
    httpx.Response(422, content=fixture('power_error.json')),
    httpx.Response(200, content=fixture('power_error.json')),  # 200 dönse bile yapı yanlış
    httpx.Response(200, content=b'<html>Service Unavailable</html>'),
])
def test_error_response_is_never_saved_as_data(tmp_path, response):
    result = power(tmp_path, lambda _r: response).download(SITE, 2020, 2021)
    assert result.payloads == [] and len(result.failures) == 1
    assert not list((tmp_path / 'raw').rglob('*.json'))


def test_retry_is_bounded_then_fails(tmp_path):
    calls = []

    def handler(request):
        calls.append(request)
        return httpx.Response(503)

    result = power(tmp_path, handler).download(SITE, 2020, 2021)
    assert len(calls) == CONFIG['power']['max_retries'] + 1
    assert 'HTTP 503' in result.failures[0]['error']


def test_client_error_is_not_retried(tmp_path):
    calls = []

    def handler(request):
        calls.append(request)
        return httpx.Response(422, content=fixture('power_error.json'))

    power(tmp_path, handler).download(SITE, 2020, 2021)
    assert len(calls) == 1


def test_timeout_is_reported_as_failure(tmp_path):
    def handler(request):
        raise httpx.ReadTimeout('timeout', request=request)

    result = power(tmp_path, handler).download(SITE, 2020, 2021)
    assert 'ReadTimeout' in result.failures[0]['error']


def test_raw_response_saved_unchanged_with_url_and_time_then_cached(tmp_path):
    calls = []

    def handler(request):
        calls.append(request)
        return power_ok(request)

    power(tmp_path, handler).download(SITE, 2020, 2021)
    power(tmp_path, handler).download(SITE, 2020, 2021)  # ikinci çalıştırma önbellekten
    assert len(calls) == 1
    folder = tmp_path / 'raw' / 'power' / SITE['id']
    assert (folder / 'monthly_2020_2021.json').read_bytes() == fixture('power_monthly.json')
    meta = json.loads((folder / 'monthly_2020_2021.meta.json').read_text(encoding='utf-8'))
    assert meta['url'].startswith('https://power.larc.nasa.gov/api/temporal/monthly/point?')
    assert 'latitude=37.57' in meta['url'] and meta['fetched_at'] and meta['status'] == 200


def test_offline_mode_does_not_touch_network(tmp_path):
    def handler(_request):
        raise AssertionError('ağa çıkılmamalı')

    result = power(tmp_path, handler, offline=True).download(SITE, 2020, 2021)
    assert 'önbellekte yok' in result.failures[0]['error']


# --- MODIS -------------------------------------------------------------------

def modis_result(tmp_path):
    source = modis(tmp_path, modis_ok)
    return source.clean(SITE, source.download(SITE, 2020, 2020).payloads, 2020, 2020)


def test_modis_quality_filter_and_valid_pixel_fraction(tmp_path):
    rows = {(r.variable, r.month): r for r in modis_result(tmp_path).rows}
    january = rows[('NDVI', 1)]
    # A2020001: 6/9 piksel geçerli, ortalama 0.30 (bulutlu 0.9 değerleri dışarıda); A2020017: 9/9, 0.50
    assert january.value == pytest.approx((0.30 + 0.50) / 2)
    assert january.quality == pytest.approx((6 / 9 + 1) / 2, abs=1e-4)
    assert january.flag == 'ok' and january.unit == 'birimsiz'
    assert rows[('EVI', 1)].value == pytest.approx((0.20 + 0.40) / 2)


def test_modis_low_quality_month_is_null_not_zero(tmp_path):
    result = modis_result(tmp_path)
    february = next(r for r in result.rows if r.variable == 'NDVI' and r.month == 2)
    # Kar/buz kompoziti ve 1/9 geçerli pikselli kompozit: ikisi de eşiğin altında
    assert february.value is None and february.flag == 'low_quality'
    assert february.quality == pytest.approx((0 + 1 / 9) / 2, abs=1e-4)
    rejected = [c['date'] for c in result.details['rejected_composites'] if c['variable'] == 'NDVI']
    assert rejected == ['2020-02-02', '2020-02-18']


def test_modis_accepted_quality_values_come_from_config(tmp_path):
    relaxed = {**CONFIG['modis'], 'accepted_pixel_reliability': [0, 2]}
    source = ModisSource(relaxed, RawStore(tmp_path / 'raw'), client_for(modis_ok))
    payloads = source.download(SITE, 2020, 2020).payloads
    february = next(r for r in source.clean(SITE, payloads, 2020, 2020).rows
                    if r.variable == 'NDVI' and r.month == 2)
    assert february.value == pytest.approx(-0.02)


def test_modis_without_quality_bands_produces_no_value(tmp_path):
    payload = json.loads(fixture('modis_subset.json'))
    payload['subset'] = [item for item in payload['subset'] if 'reliability' not in item['band']]
    source = modis(tmp_path, modis_ok)
    rows = source.clean(SITE, [payload], 2020, 2020).rows
    assert rows and all(r.value is None for r in rows)


def test_modis_duplicate_composites_are_counted_once(tmp_path):
    payload = json.loads(fixture('modis_subset.json'))
    source = modis(tmp_path, modis_ok)
    once = source.clean(SITE, [payload], 2020, 2020)
    twice = source.clean(SITE, [payload, payload], 2020, 2020)
    assert twice.duplicates == len(payload['subset']) and once.duplicates == 0
    assert twice.rows == once.rows


def test_modis_requests_respect_date_limit_and_period(tmp_path):
    requested = []

    def handler(request):
        requested.append(request)
        return modis_ok(request)

    limited = {**CONFIG['modis'], 'max_dates_per_request': 2}
    ModisSource(limited, RawStore(tmp_path / 'raw'), client_for(handler)).download(SITE, 2020, 2020)
    subsets = [(r.url.params['startDate'], r.url.params['endDate']) for r in requested if r.url.path.endswith('/subset')]
    # 2019 dönem dışında; istekler yeniden eskiye gider
    assert subsets == [('A2020033', 'A2020049'), ('A2020001', 'A2020017')]
    assert all(r.headers['accept'] == 'application/json' for r in requested)


def test_modis_error_body_is_not_saved(tmp_path):
    def handler(request):
        if request.url.path.endswith('/dates'):
            return modis_ok(request)
        return httpx.Response(200, json={'subset': []})

    result = modis(tmp_path, handler).download(SITE, 2020, 2020)
    assert result.payloads == [] and len(result.failures) == 1
    assert [p.name for p in (tmp_path / 'raw').rglob('subset_*')] == []


def test_modis_date_parsing():
    assert parse_modis_date('A2020049').isoformat() == '2020-02-18'
    with pytest.raises(SourceError):
        parse_modis_date('2020049')


# --- Tablo, tekrarlar, rapor ---------------------------------------------------

def test_duplicate_rows_are_detected_and_first_kept():
    first = Row('s', 2020, 1, 'T2M', 1.0, 'C', 'x', None, 'ok')
    unique, duplicates = dedupe([first, replace(first, value=9.0), replace(first, month=2)])
    assert len(unique) == 2 and unique[0].value == 1.0
    assert [d.value for d in duplicates] == [9.0]


def test_table_keeps_null_and_rejects_duplicate_keys(tmp_path):
    import sqlite3
    row = Row('s', 2020, 1, 'T2M', None, 'C', 'x', None, 'missing')
    write_rows(tmp_path / 'clean.sqlite', [row])
    assert read_rows(tmp_path / 'clean.sqlite') == [row]
    with pytest.raises(sqlite3.IntegrityError):
        write_rows(tmp_path / 'clean.sqlite', [row, row])


@pytest.fixture
def pipeline(tmp_path):
    store = RawStore(tmp_path / 'raw')

    def broken(_request):
        return httpx.Response(503)

    sources = [PowerSource(CONFIG['power'], store, client_for(power_ok)),
               ModisSource(CONFIG['modis'], store, client_for(modis_ok))]
    report = run(sources, [SITE], CONFIG, tmp_path, 2020, 2021, log=lambda _line: None)
    return tmp_path, report, broken


def test_quality_report_counts_and_common_period(pipeline):
    tmp_path, report, _ = pipeline
    coverage = {(c['site'], c['variable']): c for c in report['coverage']}
    t2m = coverage[(SITE['id'], 'T2M')]
    assert (t2m['expected_months'], t2m['valid_months'], t2m['missing_months']) == (24, 23, ['2021-02'])
    ndvi = coverage[(SITE['id'], 'NDVI')]
    assert ndvi['valid_months'] == 1 and ndvi['low_quality_months'] == ['2020-02']
    assert len(ndvi['missing_months']) == 23
    assert report['common_period']['start'] == '2020-01' and report['common_period']['end'] == '2020-01'
    assert report['modis_composites'][SITE['id']]['rejected_ndvi_by_calendar_month'] == {'2': 2}
    assert report['duplicates'] == {'power': 0, 'modis': 0, 'table': 0}
    assert 'mm/day' in (tmp_path / 'quality_report.md').read_text(encoding='utf-8')


def test_quality_report_distinguishes_nonoverlap_from_absent_data():
    from app.data.quality import build_report
    from app.data.quality import variable_info
    info = variable_info(CONFIG)
    rows = [Row(SITE['id'], 2020, 1 if variable == 'NDVI' else 2, variable,
                0.5, info[variable]['unit'], info[variable]['source'], 1, 'ok')
            for variable in ('T2M', 'PRECTOTCORR', 'NDVI', 'EVI')]
    report = build_report(rows, [SITE], CONFIG, 2020, 2020)
    assert report['common_period']['start'] is None
    assert 'kesişmiyor' in report['common_period']['reason']


def test_quality_report_excludes_removed_sites_and_out_of_period_rows():
    from app.data.quality import build_report
    rows = [Row(site, year, 1, 'NDVI', 0.5, 'birimsiz', CONFIG['modis']['source_label'], 1, 'ok')
            for site, year in [(SITE['id'], 2001), (SITE['id'], 2020), ('erzurum-ova', 2020)]]
    report = build_report(rows, [SITE], CONFIG, 2001, 2025)
    assert {c['site'] for c in report['coverage']} == {SITE['id']}
    ndvi = next(c for c in report['coverage'] if c['variable'] == 'NDVI')
    assert ndvi['valid_months'] == 1 and ndvi['first_valid'] == '2020-01'


def test_one_source_failing_does_not_stop_the_other(tmp_path):
    store = RawStore(tmp_path / 'raw')
    sources = [PowerSource(CONFIG['power'], store, client_for(power_ok)),
               ModisSource(CONFIG['modis'], store, client_for(lambda _r: httpx.Response(404)))]
    report = run(sources, [SITE], CONFIG, tmp_path, 2020, 2021, log=lambda _line: None)
    assert [f['source'] for f in report['failed_requests']] == ['modis']
    assert len(read_rows(tmp_path / 'clean.sqlite', variable='T2M')) == 24
    assert report['common_period']['start'] is None


# --- Uç noktalar ---------------------------------------------------------------

def api(data_dir) -> TestClient:
    return TestClient(create_app(settings=Settings(), data_dir=data_dir))


def test_sites_endpoint_lists_configured_sites(tmp_path):
    with api(tmp_path) as client:
        body = client.get('/api/sites').json()
    assert [s['id'] for s in body['sites']] == [s['id'] for s in load_sites()]
    assert 3 <= len(body['sites']) <= 6
    assert all({'id', 'name', 'latitude', 'longitude', 'description'} <= set(s) for s in body['sites'])


def test_series_endpoint_returns_unit_source_and_nulls(pipeline):
    tmp_path, _, _ = pipeline
    with api(tmp_path) as client:
        body = client.get('/api/series', params={'site': SITE['id'], 'variable': 'PRECTOTCORR'}).json()
        t2m = client.get('/api/series', params={'site': SITE['id'], 'variable': 'T2M'}).json()
        ndvi = client.get('/api/series', params={'site': SITE['id'], 'variable': 'NDVI'}).json()
    assert body['unit'] == 'mm/day' and 'POWER' in body['source'] and 'toplam değil' in body['aggregation']
    assert len(body['points']) == 24
    assert {'year': 2021, 'month': 2, 'value': None, 'quality': None, 'flag': 'missing'} in t2m['points']
    assert ndvi['points'][0]['quality'] == pytest.approx(0.8333, abs=1e-4)


def test_series_endpoint_errors(tmp_path):
    with api(tmp_path) as client:
        assert client.get('/api/series', params={'site': 'x', 'variable': 'T2M'}).json()['detail']['code'] == 'unknown_site'
        assert client.get('/api/series', params={'site': SITE['id'], 'variable': 'x'}).status_code == 404
        empty = client.get('/api/series', params={'site': SITE['id'], 'variable': 'T2M'})
        assert empty.status_code == 503 and empty.json()['detail']['code'] == 'data_unavailable'
        assert client.get('/api/data-coverage').status_code == 503


def test_data_coverage_endpoint_serves_report(pipeline):
    tmp_path, report, _ = pipeline
    with api(tmp_path) as client:
        body = client.get('/api/data-coverage').json()
    assert body['common_period'] == report['common_period'] and len(body['coverage']) == 4
