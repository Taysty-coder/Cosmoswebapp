"""Faz 4 analiz testleri. Yapay serilerle çalışır; ağa ve gerçek veriye dokunmaz."""
import random

import pytest
from fastapi.testclient import TestClient
from scipy import stats

from app.analysis import core
from app.analysis.service import analyze_site, analyze_variable, compare_sites, load_analysis_config
from app.config import Settings
from app.data.quality import variable_info
from app.data.sources.base import Row, load_config, load_sites
from app.data.store import DB_NAME, write_rows
from app.main import create_app

CONFIG = load_analysis_config()
INFO = variable_info(load_config())
SITES = load_sites()
START, END = CONFIG['period']['start_year'], CONFIG['period']['end_year']
REF = (CONFIG['reference']['start_year'], CONFIG['reference']['end_year'])
MIN_REF = CONFIG['reference']['min_years_per_calendar_month']
TREND = CONFIG['trend']
SEASON = [2.0, 4.0, 8.0, 13.0, 18.0, 23.0, 26.0, 26.0, 21.0, 15.0, 9.0, 4.0]


def make_series(value, start=START, end=END) -> core.Series:
    return {(year, month): value(year, month) for year in range(start, end + 1) for month in range(1, 13)}


def run_trend(series: core.Series) -> tuple[list[dict], list[dict], dict]:
    clim = core.climatology(series, *REF, MIN_REF)
    points = core.anomalies(series, clim, START, END)
    annual = core.annual_means(points, TREND['min_valid_months_per_year'])
    return points, annual, core.trend(annual, TREND['min_years'], TREND['confidence'], TREND['alpha'])


# --- Sapma ve eğilim -------------------------------------------------------------

def test_ndvi_short_period_exposes_observations_without_inventing_trend():
    rows = [Row(SITES[0]['id'], year, 1, 'NDVI', 0.5, 'birimsiz', 'MODIS', 1, 'ok')
            for year in range(2001, 2026)]
    result = analyze_variable(SITES[0]['id'], 'NDVI', rows, CONFIG, INFO['NDVI'])
    assert result['coverage']['expected_months'] == 84
    assert result['coverage']['valid_months'] == 7
    assert len(result['observations']['points']) == 84
    assert result['observations']['points'][0]['year'] == 2019
    assert result['observations']['points'][1]['value'] is None
    assert result['trend']['status'] == 'insufficient_data'
    recent = result['recent_ndvi']
    assert recent['trend']['status'] == 'insufficient_data'
    assert recent['period_mean'] is None
    assert all(season['mean'] is None for season in recent['seasonal'])


def test_ndvi_recent_controls_for_month_and_excludes_quality_rejected_observations():
    site = SITES[0]['id']
    rows = [
        Row(site, y, m, 'NDVI', 0.1 + m * 0.05 + (y - 2019) * 0.004,
            'birimsiz', 'MODIS', 1, 'bad_quality' if (y, m) in [(2019, 1), (2024, 12)] else 'ok')
        for y in range(2019, 2026) for m in range(1, 13)
    ]
    result = analyze_variable(site, 'NDVI', rows, CONFIG, INFO['NDVI'])
    assert result['trend']['reason'] == 'reference_insufficient'
    assert result['coverage']['valid_months'] == 82
    recent = result['recent_ndvi']
    assert recent['coverage_fraction'] == pytest.approx(82 / 84, abs=1e-6)
    assert recent['trend'] == {'status': 'ok', 'slope_per_year': 0.004}
    assert recent['annual'][0]['mean'] is None
    assert recent['annual'][1]['paired_months'] == 11
    assert recent['annual'][1]['change_from_previous'] == pytest.approx(0.004)
    january, february = result['observations']['points'][12:14]
    assert january['change_from_previous_year'] is None
    assert february['change_from_previous_year'] == pytest.approx(0.004)
    assert recent['seasonal'][0]['n_months'] == 19
    assert recent['period_mean'] == pytest.approx(0.43706, abs=1e-5)


def test_ndvi_historical_data_uses_existing_long_term_policy():
    rows = rows_for(SITES[0]['id'], 'NDVI', make_series(lambda y, m: 0.1 + m * 0.05 + (y - START) * 0.004))
    result = analyze_variable(SITES[0]['id'], 'NDVI', rows, CONFIG, INFO['NDVI'])
    assert result['trend']['status'] == 'ok'
    assert result['trend']['period'] == CONFIG['period']
    assert result['trend']['slope_per_decade'] == pytest.approx(0.04)
    assert 'recent_ndvi' not in result

def test_known_linear_trend_is_recovered_exactly():
    series = make_series(lambda y, m: SEASON[m - 1] + 0.05 * (y - START))
    _, annual, result = run_trend(series)
    assert all(item['n_months'] == 12 for item in annual)
    assert result['status'] == 'ok' and result['n_years'] == 25
    assert result['slope_per_decade'] == pytest.approx(0.5, abs=1e-6)
    assert result['ci_low'] == pytest.approx(0.5, abs=1e-6) and result['ci_high'] == pytest.approx(0.5, abs=1e-6)
    assert result['significant'] and result['direction'] == 'increasing'
    assert result['period'] == {'start_year': START, 'end_year': END}
    assert len(result['line']) == 25 and all(p['low'] <= p['value'] <= p['high'] + 1e-9 for p in result['line'])


def test_known_trend_with_noise_is_inside_confidence_interval():
    noise = random.Random(7)
    series = make_series(lambda y, m: SEASON[m - 1] - 0.08 * (y - START) + noise.gauss(0, 0.6))
    _, _, result = run_trend(series)
    assert result['slope_per_decade'] == pytest.approx(-0.8, abs=0.15)
    assert result['ci_low'] <= -0.8 <= result['ci_high'] and result['ci_low'] < result['ci_high']
    assert result['direction'] == 'decreasing' and result['p_value'] < 0.05


def test_constant_series_has_zero_anomaly_and_no_significant_trend():
    points, _, result = run_trend(make_series(lambda y, m: 15.3))
    assert all(p['anomaly'] == pytest.approx(0, abs=1e-9) for p in points)
    assert result['status'] == 'ok' and result['slope_per_decade'] == 0
    assert result['p_value'] == 1.0 and not result['significant']
    assert result['direction'] == 'not_significant'  # "değişim yok" diye sunulmaz


def test_seasonal_only_series_has_no_anomaly_and_no_trend():
    points, annual, result = run_trend(make_series(lambda y, m: SEASON[m - 1]))
    assert max(abs(p['anomaly']) for p in points) < 1e-9
    assert all(abs(item['mean']) < 1e-9 for item in annual)
    assert result['slope_per_decade'] == 0 and result['direction'] == 'not_significant'


def test_missing_months_are_not_filled_and_thin_years_are_dropped():
    series = make_series(lambda y, m: SEASON[m - 1] + 0.05 * (y - START))
    for month in (1, 2, 3):
        del series[(2010, month)]      # 9 geçerli ay: yıl eşiğin altında kalır
    del series[(2015, 7)]              # 11 geçerli ay: yıl kullanılır
    points, annual, result = run_trend(series)
    gap = next(p for p in points if (p['year'], p['month']) == (2010, 2))
    assert gap['value'] is None and gap['anomaly'] is None
    by_year = {item['year']: item for item in annual}
    assert by_year[2010] == {'year': 2010, 'n_months': 9, 'mean': None}
    assert by_year[2015]['n_months'] == 11 and by_year[2015]['mean'] is not None
    assert result['n_years'] == 24 and result['n_months'] == 23 * 12 + 11
    assert result['slope_per_decade'] == pytest.approx(0.5, abs=0.02)


def test_too_few_years_produces_no_trend():
    series = make_series(lambda y, m: SEASON[m - 1] + 0.05 * (y - START))
    for year in range(2012, END + 1):
        for month in range(1, 13):
            series.pop((year, month))
    _, _, result = run_trend({key: value for key, value in series.items()})
    # Referans dönemde takvim ayı başına yalnızca 11 yıl kalır: sapma hesaplanamaz, eğilim de üretilmez.
    assert result['status'] == 'insufficient_data' and result['reason'] == 'too_few_years'
    assert result['available_years'] == 0 and 'slope_per_decade' not in result


def test_reference_mean_needs_minimum_samples():
    series = make_series(lambda y, m: 1.0)
    for year in range(REF[0], REF[0] + 6):
        del series[(year, 5)]
    clim = core.climatology(series, *REF, MIN_REF)
    assert clim[5] == {'month': 5, 'n': 14, 'mean': None}
    assert clim[4]['n'] == 20 and clim[4]['mean'] == pytest.approx(1.0)
    assert all(p['anomaly'] is None for p in core.anomalies(series, clim, START, END) if p['month'] == 5)


def test_mann_kendall_matches_reference_values():
    increasing = [float(i) for i in range(10)]
    result = core.mann_kendall(increasing)
    assert result['s'] == 45 and result['tau'] == 1.0
    assert result['p_value'] == pytest.approx(8.3e-5, rel=0.05)
    values = [3.1, 2.4, 5.0, 4.2, 6.6, 1.9, 7.3, 6.0, 8.8, 7.9, 9.4, 5.5]
    assert core.mann_kendall(values)['tau'] == pytest.approx(stats.kendalltau(range(len(values)), values).statistic)
    assert core.mann_kendall([2.0] * 8)['p_value'] == 1.0


# --- Olay oranları ---------------------------------------------------------------

def test_event_threshold_is_strict_and_comes_from_reference_period():
    series = make_series(lambda y, m: float(y - START))  # referansta 0..19, sonra 20..24
    thresholds = core.percentile_thresholds(series, *REF, 80, MIN_REF)
    assert thresholds[1] == pytest.approx(15.2)
    flags = core.event_flags(series, thresholds, 'above')
    assert not flags[(START + 15, 1)] and flags[(START + 16, 1)]
    reference_rate = core.event_rate(flags, *REF, 0.8)
    assert reference_rate['value'] == pytest.approx(0.2) and reference_rate['n_months'] == 240
    recent = core.event_rate(flags, REF[1] + 1, END, 0.8)
    assert recent['value'] == 1.0 and recent['n_flagged'] == 60
    constant = make_series(lambda y, m: 4.0)
    assert not any(core.event_flags(constant, core.percentile_thresholds(constant, *REF, 20, MIN_REF), 'below').values())


def test_event_rate_needs_enough_months_and_joint_uses_common_months():
    flags = {(2021, month): True for month in range(1, 7)}
    result = core.event_rate(flags, 2021, 2025, 0.8)
    assert result['status'] == 'insufficient_data' and result['available_months'] == 6 and 'value' not in result
    # Referans sonrası pencere boşsa (referans dönemin sonuna kadar uzanıyorsa) bölme hatası olmaz.
    assert core.event_rate(flags, 2026, 2025, 0.8)['status'] == 'insufficient_data'
    hot = {(2021, 1): True, (2021, 2): True, (2021, 3): False}
    dry = {(2021, 1): True, (2021, 2): False, (2021, 4): True}
    assert core.joint_flags(hot, dry) == {(2021, 1): True, (2021, 2): False}


# --- Alan analizi ve karşılaştırma -----------------------------------------------

def rows_for(site_id: str, variable: str, series: core.Series) -> list[Row]:
    unit = CONFIG['variables'][variable]['table_unit']
    return [Row(site_id, year, month, variable, value, unit, INFO[variable]['source'], None, 'ok')
            for (year, month), value in series.items()]


def site_rows(site_id: str, warming: float = 0.05) -> dict[str, list[Row]]:
    noise = random.Random(site_id)
    return {
        'T2M': rows_for(site_id, 'T2M', make_series(
            lambda y, m: SEASON[m - 1] + warming * (y - START) + noise.gauss(0, 0.4))),
        'PRECTOTCORR': rows_for(site_id, 'PRECTOTCORR', make_series(
            lambda y, m: max(0.0, 2.0 + noise.gauss(0, 0.8)))),
        # NDVI indirmesi yarım: yalnızca birkaç ay var.
        'NDVI': rows_for(site_id, 'NDVI', {(2019, month): 0.3 + month / 100 for month in range(1, 7)}),
    }


def analysis_for(index: int = 0, warming: float = 0.05) -> dict:
    site = SITES[index]
    return analyze_site(site, site_rows(site['id'], warming), CONFIG, INFO)


def test_site_analysis_reports_units_period_reference_and_ids():
    result = analysis_for()
    site_id = SITES[0]['id']
    assert result['period'] == CONFIG['period'] and result['reference'] == {'start_year': 2001, 'end_year': 2020}
    t2m, rain = result['variables']['T2M'], result['variables']['PRECTOTCORR']
    assert t2m['trend']['id'] == f'trend:{site_id}:T2M' and t2m['anomaly']['id'] == f'anomaly:{site_id}:T2M'
    assert t2m['trend']['unit'] == '°C/10 yıl' and t2m['trend']['n_years'] == 25 and t2m['anomaly']['n'] == 300
    assert t2m['anomaly']['reference']['samples_per_calendar_month'] == [20] * 12
    assert t2m['trend']['direction'] == 'increasing' and t2m['data_kind'] == 'reanalysis'
    # Yağış aylık ortalama günlük yağıştır; aylık toplam gibi sunulmaz.
    assert rain['unit'] == 'mm/gün' and 'aylık toplam değil' in rain['unit_note']
    assert rain['trend']['unit'] == '(mm/gün)/10 yıl' and 'POWER' in rain['source']
    features = result['fingerprint']['features']
    assert [f['key'] for f in features] == [
        'T2M_trend', 'PRECTOTCORR_trend', 'NDVI_trend', 'high_temperature', 'low_precipitation', 'low_ndvi',
        'high_temperature_and_low_precipitation']
    ids = [f['id'] for f in features]
    assert len(set(ids)) == len(ids) and f'rate:{site_id}:high_temperature' in ids
    hot = next(f for f in features if f['key'] == 'high_temperature')
    assert hot['status'] == 'ok' and hot['n_months'] == 300 and hot['recent']['n_months'] == 60
    assert hot['recent']['value'] > hot['threshold']['expected_in_reference'] == 0.2


def test_incomplete_ndvi_reports_insufficient_data_instead_of_numbers():
    result = analysis_for()
    ndvi = result['variables']['NDVI']
    assert ndvi['coverage']['valid_months'] == 6
    for finding in (ndvi['anomaly'], ndvi['trend']):
        assert finding['status'] == 'insufficient_data' and finding['reason'] == 'reference_insufficient'
        assert finding['message']
    assert ndvi['anomaly']['points'] == [] and ndvi['annual'] == []
    assert 'slope_per_decade' not in ndvi['trend'] and 'line' not in ndvi['trend']
    features = {f['key']: f for f in result['fingerprint']['features']}
    for key in ('NDVI_trend', 'low_ndvi'):
        assert features[key]['status'] == 'insufficient_data' and 'value' not in features[key]
    # NDVI eksikliği diğer değişkenleri etkilemez.
    assert features['T2M_trend']['status'] == 'ok' and features['high_temperature']['status'] == 'ok'


def test_site_without_rows_and_unit_mismatch_produce_no_result():
    site = SITES[0]
    empty = analyze_site(site, {}, CONFIG, INFO)
    assert all(v['trend']['reason'] == 'no_data' for v in empty['variables'].values())
    rows = site_rows(site['id'])
    rows['PRECTOTCORR'] = [Row(r.site, r.year, r.month, r.variable, r.value, 'mm/month', r.source, None, 'ok')
                           for r in rows['PRECTOTCORR']]
    wrong = analyze_site(site, rows, CONFIG, INFO)
    assert wrong['variables']['PRECTOTCORR']['trend']['reason'] == 'unit_mismatch'
    assert next(f for f in wrong['fingerprint']['features'] if f['key'] == 'low_precipitation')['status'] \
        == 'insufficient_data'


def test_site_compared_with_itself_has_zero_differences():
    analysis = analysis_for()
    result = compare_sites(analysis, analysis)
    assert result['same_site'] and result['id'] == f'compare:{SITES[0]["id"]}:{SITES[0]["id"]}'
    features = {f['key']: f for f in result['features']}
    for key in ('T2M_trend', 'PRECTOTCORR_trend', 'high_temperature', 'low_precipitation',
                'high_temperature_and_low_precipitation'):
        assert features[key]['status'] == 'ok' and features[key]['difference_a_minus_b'] == 0
    assert features['T2M_trend']['ci_overlap'] is True and features['T2M_trend']['direction_relation'] == 'same'
    assert features['high_temperature']['recent_difference_a_minus_b'] == 0
    assert features['NDVI_trend']['status'] == 'insufficient_data' and 'difference_a_minus_b' not in features['NDVI_trend']
    # Tek bir benzerlik puanı üretilmez.
    assert not any('similar' in key or 'score' in key for key in result)


def test_comparison_reports_direction_and_interval_overlap():
    warming, cooling = analysis_for(0, 0.08), analysis_for(1, -0.08)
    feature = next(f for f in compare_sites(warming, cooling)['features'] if f['key'] == 'T2M_trend')
    assert feature['direction_a'] == 'increasing' and feature['direction_b'] == 'decreasing'
    assert feature['direction_relation'] == 'opposite' and feature['ci_overlap'] is False
    assert feature['difference_a_minus_b'] == pytest.approx(1.6, abs=0.3)
    assert feature['a_id'].startswith('trend:') and feature['id'].startswith('compare:')
    flat = analysis_for(2, 0.0)
    undetermined = next(f for f in compare_sites(warming, flat)['features'] if f['key'] == 'T2M_trend')
    assert undetermined['direction_b'] == 'not_significant' and undetermined['direction_relation'] == 'undetermined'


# --- Uç noktalar -----------------------------------------------------------------

def api(data_dir) -> TestClient:
    return TestClient(create_app(settings=Settings(), data_dir=data_dir))


@pytest.fixture
def table(tmp_path):
    rows = [row for site in SITES[:2] for series in site_rows(site['id']).values() for row in series]
    write_rows(tmp_path / DB_NAME, rows)
    return tmp_path


def test_analyses_endpoint_returns_findings_with_ids(table):
    with api(table) as client:
        response = client.post('/api/analyses', json={'site': SITES[0]['id']})
        no_rows = client.post('/api/analyses', json={'site': SITES[2]['id']})
    body = response.json()
    assert response.status_code == 200 and body['site']['id'] == SITES[0]['id']
    assert body['variables']['T2M']['trend']['status'] == 'ok'
    assert body['variables']['NDVI']['trend']['status'] == 'insufficient_data'
    assert any('yeniden analiz' in note for note in body['notes'])
    assert any('çözünürlüğünü artırmaz' in note for note in body['notes'])
    assert no_rows.status_code == 200
    assert all(v['trend']['reason'] == 'no_data' for v in no_rows.json()['variables'].values())


def test_comparisons_endpoint_uses_same_period_reference_and_method(table):
    with api(table) as client:
        response = client.post('/api/comparisons', json={'site_a': SITES[0]['id'], 'site_b': SITES[1]['id']})
    body = response.json()
    assert response.status_code == 200 and not body['same_site']
    assert body['a']['period'] == body['b']['period'] == body['period']
    assert body['a']['reference'] == body['b']['reference'] == body['reference']
    assert body['a']['method'] == body['b']['method']
    assert len(body['features']) == 7


def test_analysis_endpoint_errors(tmp_path, table):
    with api(tmp_path / 'empty') as client:
        missing = client.post('/api/analyses', json={'site': SITES[0]['id']})
    assert missing.status_code == 503 and missing.json()['detail']['code'] == 'data_unavailable'
    with api(table) as client:
        unknown = client.post('/api/analyses', json={'site': 'bilinmeyen-alan'})
        invalid = client.post('/api/analyses', json={'site': 'DROP TABLE; --'})
        extra = client.post('/api/comparisons', json={'site_a': SITES[0]['id'], 'site_b': 'yok', 'sql': 'x'})
        half = client.post('/api/comparisons', json={'site_a': SITES[0]['id'], 'site_b': 'yok'})
    assert unknown.status_code == 404 and unknown.json()['detail']['code'] == 'unknown_site'
    assert invalid.status_code == 422 and 'Mesaj' not in invalid.json()['detail']['message']
    assert extra.status_code == 422 and half.status_code == 404
