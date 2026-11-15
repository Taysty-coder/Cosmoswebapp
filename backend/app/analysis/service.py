"""Temiz tablodaki satırlardan alan analizi ve iki alan karşılaştırması üretir.

Her bulgunun kararlı bir kimliği vardır (`trend:alan:değişken` gibi); Faz 5'te ASTRA
bunlara atıf yapar. Veri yetersizse bulgu sayı içermez, nedenini söyler.
"""
import json
import math
from itertools import combinations
from pathlib import Path

from ..data.sources.base import Row, load_sites
from . import core
from .statistics import annual_trend, relationship
from .vegetation import summarize_recent

CONFIG_PATH = Path(__file__).with_name('config.json')

NOTES = [
    'Sıcaklık ve yağış NASA POWER (MERRA-2) kaynaklıdır: yeniden analiz/model tabanlı veridir, '
    'istasyon ölçümü değildir.',
    'Çözünürlük farkı: POWER değeri yaklaşık ½° × ⅝° boyutunda bir ızgara hücresini, MODIS NDVI '
    'nokta çevresindeki 250 m pikselleri temsil eder. Haritada yakınlaştırmak veri '
    'çözünürlüğünü artırmaz.',
    'Yağış birimi mm/gün: aylık ortalama günlük yağıştır, aylık toplam değildir.',
    'Çalışma alanı adı bir etikettir; değerler idari sınır ortalaması değildir.',
    'Oran özellikleri önceden tanımlı eşiklere göre hesaplanan betimleyici sayılardır; '
    'kuraklık ya da afet teşhisi değildir.',
    'Eğilimler arasındaki ilişki nedensellik göstermez.',
    'Eğilim: tam ve ardışık yıllarda OLS; HAC belirsizliği yaklaşık olup kısa serilerde sınırlıdır. '
    'p değerleri ve güven aralıkları, katalogdaki çalışma alanları ile analiz değişkenlerinin oluşturduğu '
    'test ailesi için Bonferroni düzeltmelidir. '
    'Grafik bandı yalnızca eğim belirsizliğini gösterir.',
]


def load_analysis_config() -> dict:
    config = json.loads(CONFIG_PATH.read_text(encoding='utf-8'))
    # Düzeltme ailesi planlanan testlerden oluşur; veri eksiği olan seriler paydayı küçültmez.
    config['trend']['test_family_size'] = len(load_sites()) * len(config['variables'])
    return config


def _series(rows: list[Row], start_year: int, end_year: int) -> core.Series:
    return {(r.year, r.month): r.value for r in rows
            if r.value is not None and math.isfinite(r.value) and r.flag == 'ok'
            and start_year <= r.year <= end_year}


def _ym(key: tuple[int, int]) -> str:
    return f'{key[0]:04d}-{key[1]:02d}'


def _round(value, digits: int = 5):
    return None if value is None else round(value, digits)


def analyze_variable(site_id: str, variable: str, rows: list[Row], config: dict, info: dict) -> dict:
    """Tek alan, tek değişken: sapma serisi, yıllık ortalama sapmalar ve eğilim."""
    period, reference, trend_cfg = config['period'], config['reference'], config['trend']
    meta = config['variables'][variable]
    observation_period = meta.get('period', period)
    start, end = observation_period['start_year'], observation_period['end_year']
    series = _series(rows, start, end)
    historical = _series(rows, period['start_year'], period['end_year']) if variable == 'NDVI' else series
    valid = sorted(series)
    ref_info = {'start_year': reference['start_year'], 'end_year': reference['end_year'],
                'min_years_per_calendar_month': reference['min_years_per_calendar_month']}
    base = {
        'variable': variable, 'label': meta['label'], 'unit': meta['unit'], 'unit_note': meta['unit_note'],
        'source': info['source'], 'aggregation': info['aggregation'], 'data_kind': meta['data_kind'],
        'resolution': meta['resolution'],
        'observations': {'period': observation_period, 'points': [
            {'year': year, 'month': month, 'value': _round(series.get((year, month)))}
            for year in range(start, end + 1) for month in range(1, 13)]},
        'coverage': {'expected_months': (end - start + 1) * 12, 'valid_months': len(valid),
                     'first_valid': _ym(valid[0]) if valid else None,
                     'last_valid': _ym(valid[-1]) if valid else None},
    }
    anomaly_id, trend_id = f'anomaly:{site_id}:{variable}', f'trend:{site_id}:{variable}'
    trend_meta = {'id': trend_id, 'unit': meta['trend_unit'], 'method': trend_cfg['method'],
                  'source': info['source'], 'reference': ref_info}

    def without_result(problem: dict) -> dict:
        return {**base,
                'anomaly': {'id': anomaly_id, 'unit': meta['unit'], 'reference': ref_info, **problem,
                            'points': []},
                'annual': [], 'trend': {**trend_meta, **problem}}

    units = {r.unit for r in rows}
    if not historical:
        return without_result(core.insufficient('no_data', 'Bu alan ve değişken için geçerli veri yok.'))
    if units != {meta['table_unit']}:
        base['observations']['points'] = [{**point, 'value': None} for point in base['observations']['points']]
        return without_result(core.insufficient(
            'unit_mismatch', f'Tablodaki birim beklenenden farklı: {", ".join(sorted(units))}.'))

    # Recent coverage metadata stays separate from the historical reference and trend.
    # If historical observations are added, the existing long-term policy can use them.
    clim = core.climatology(historical, reference['start_year'], reference['end_year'],
                            reference['min_years_per_calendar_month'])
    samples = [clim[month]['n'] for month in range(1, 13)]
    months_with_reference = sum(1 for month in range(1, 13) if clim[month]['mean'] is not None)
    ref_info = {**ref_info, 'samples_per_calendar_month': samples,
                'calendar_months_with_reference': months_with_reference}
    trend_meta['reference'] = ref_info
    if variable == 'NDVI' and valid:
        base['recent_ndvi'] = summarize_recent(series, start, end, config['ndvi_recent'])
        for point in base['observations']['points']:
            year, month = point['year'], point['month']
            before, now = series.get((year - 1, month)), series.get((year, month))
            point['change_from_previous_year'] = _round(now - before) if before is not None and now is not None else None
    if months_with_reference == 0:
        return without_result(core.insufficient(
            'reference_insufficient',
            f'Referans dönemde ({reference["start_year"]}–{reference["end_year"]}) her takvim ayı için en az '
            f'{reference["min_years_per_calendar_month"]} yıl gerekir; en fazla {max(samples)} yıl var.',
            required_years=reference['min_years_per_calendar_month'], available_years=max(samples)))

    points = core.anomalies(historical, clim, period['start_year'], period['end_year'])
    annual = core.annual_means(points, trend_cfg['min_valid_months_per_year'])
    result = annual_trend(annual, trend_cfg)
    if result['status'] == 'ok':
        base.pop('recent_ndvi', None)
    if result['status'] == 'ok':
        for key in ('slope_per_decade', 'ci_low', 'ci_high', 'tau'):
            result[key] = _round(result[key])
        result['p_value'] = _round(result['p_value'], 6)
        result['line'] = [{'year': p['year'], 'value': _round(p['value']), 'low': _round(p['low']),
                           'high': _round(p['high'])} for p in result['line']]
    return {
        **base,
        'anomaly': {'id': anomaly_id, 'status': 'ok', 'unit': meta['unit'], 'reference': ref_info,
                    'n': sum(1 for p in points if p['anomaly'] is not None),
                    'points': [{'year': p['year'], 'month': p['month'], 'value': _round(p['value']),
                                'anomaly': _round(p['anomaly'])} for p in points]},
        'annual': [{'year': a['year'], 'n_months': a['n_months'], 'mean': _round(a['mean'])} for a in annual],
        'trend': {**trend_meta, **result},
    }


def _event_feature(site_id: str, key: str, label: str, flags: core.Flags | None, problem: dict | None,
                   config: dict, threshold: dict | None, variables: list[str]) -> dict:
    period, reference = config['period'], config['reference']
    feature = {'id': f'rate:{site_id}:{key}', 'key': key, 'kind': 'rate', 'label': label, 'unit': 'oran',
               'variables': variables, 'threshold': threshold,
               'reference': {'start_year': reference['start_year'], 'end_year': reference['end_year']}}
    if flags is None:
        return {**feature, **(problem or {})}
    min_fraction = config['events']['min_valid_fraction']
    full = core.event_rate(flags, period['start_year'], period['end_year'], min_fraction)
    recent = core.event_rate(flags, reference['end_year'] + 1, period['end_year'], min_fraction)
    for part in (full, recent):
        if part['status'] == 'ok':
            part['value'] = _round(part['value'])
    return {**feature, **full, 'recent': recent}


def fingerprint(site_id: str, series: dict[str, core.Series], units_ok: dict[str, bool],
                analyses: dict[str, dict], config: dict) -> dict:
    """Değişimin parmak izi: üç eğilim ve dört oran özelliği. Eşikler konfigürasyondan gelir."""
    reference, events = config['reference'], config['events']
    features = []
    for variable, meta in config['variables'].items():
        result = analyses[variable]['trend']
        feature = {'id': result['id'], 'key': f'{variable}_trend', 'kind': 'trend',
                   'label': meta['trend_label'], 'unit': meta['trend_unit'], 'variables': [variable],
                   'status': result['status']}
        if result['status'] == 'ok':
            feature.update({'value': result['slope_per_decade'], 'ci_low': result['ci_low'],
                            'ci_high': result['ci_high'], 'confidence': result['confidence'],
                            'p_value': result['p_value'], 'significant': result['significant'],
                            'direction': result['direction'], 'n_years': result['n_years'],
                            'period': result['period']})
        else:
            feature.update({'reason': result['reason'], 'message': result['message']})
        features.append(feature)

    flag_sets: dict[str, core.Flags | None] = {}
    problems: dict[str, dict] = {}
    for key, definition in events['definitions'].items():
        variable = definition['variable']
        thresholds = core.percentile_thresholds(series[variable], reference['start_year'], reference['end_year'],
                                                definition['percentile'],
                                                reference['min_years_per_calendar_month'])
        threshold = {'percentile': definition['percentile'], 'direction': definition['direction'],
                     'basis': 'Aynı takvim ayının referans dönem dağılımı; eşiğe eşit değer sayılmaz.',
                     'expected_in_reference': (100 - definition['percentile']) / 100
                     if definition['direction'] == 'above' else definition['percentile'] / 100}
        if not units_ok[variable] or all(value is None for value in thresholds.values()):
            flag_sets[key] = None
            problems[key] = core.insufficient(
                'reference_insufficient',
                f'{config["variables"][variable]["label"]}: referans dönemde takvim ayı başına en az '
                f'{reference["min_years_per_calendar_month"]} yıl gerekir.')
        else:
            flag_sets[key] = core.event_flags(series[variable], thresholds, definition['direction'])
        features.append(_event_feature(site_id, key, definition['label'], flag_sets[key], problems.get(key),
                                       config, threshold, [variable]))

    for key, definition in events['joint'].items():
        parts = definition['events']
        variables = [events['definitions'][part]['variable'] for part in parts]
        missing = [part for part in parts if flag_sets[part] is None]
        flags = None if missing else core.joint_flags(*(flag_sets[part] for part in parts))
        features.append(_event_feature(site_id, key, definition['label'], flags,
                                       problems.get(missing[0]) if missing else None, config,
                                       {'events': parts, 'basis': 'Olayların aynı ayda birlikte görülmesi.',
                                        'expected_in_reference': None}, variables))
    return {'id': f'fingerprint:{site_id}', 'features': features}


def analyze_site(site: dict, rows_by_variable: dict[str, list[Row]], config: dict, variable_info: dict) -> dict:
    """Bir çalışma alanının tam analizi. `rows_by_variable` temiz tablodan okunan satırlardır."""
    period = config['period']
    analyses, series, units_ok = {}, {}, {}
    for variable, meta in config['variables'].items():
        rows = rows_by_variable.get(variable, [])
        analyses[variable] = analyze_variable(site['id'], variable, rows, config, variable_info[variable])
        series[variable] = _series(rows, period['start_year'], period['end_year'])
        units_ok[variable] = {r.unit for r in rows} <= {meta['table_unit']}
    relationships = []
    for a, b in combinations(config['variables'], 2):
        result = (relationship(series[a], series[b], config['relationships'])
                  if units_ok[a] and units_ok[b] else core.insufficient('unit_mismatch', 'Birim uyuşmazlığı.'))
        relationships.append({'id': f'relationship:{site["id"]}:{a}:{b}', 'variables': [a, b],
                              'sources': [variable_info[v]['source'] for v in (a, b)],
                              'spatial_support': 'Farklı POWER hücresi/MODIS penceresi' if 'NDVI' in (a, b) else 'POWER hücresi',
                              **result})
    return {
        'site': {key: site[key] for key in ('id', 'name', 'latitude', 'longitude', 'description')},
        'period': period,
        'reference': {'start_year': config['reference']['start_year'], 'end_year': config['reference']['end_year']},
        'method': {'trend': config['trend'], 'events': config['events']},
        'variables': analyses,
        'relationships': relationships,
        'fingerprint': fingerprint(site['id'], series, units_ok, analyses, config),
        'notes': NOTES,
    }


def _compare_feature(a: dict, b: dict, site_a: str, site_b: str, name_a: str, name_b: str) -> dict:
    result = {'id': f'compare:{site_a}:{site_b}:{a["key"]}', 'key': a['key'], 'kind': a['kind'],
              'label': a['label'], 'unit': a['unit'], 'a_id': a['id'], 'b_id': b['id']}
    lacking = [name for name, side in ((name_a, a), (name_b, b)) if side['status'] != 'ok']
    if lacking:
        return {**result, **core.insufficient(
            'side_insufficient', f'Karşılaştırma yapılamadı; veri yetersiz: {", ".join(dict.fromkeys(lacking))}.')}
    result.update({'status': 'ok', 'a': a['value'], 'b': b['value'],
                   'difference_a_minus_b': _round(a['value'] - b['value'])})
    if a['kind'] == 'trend':
        if a['significant'] and b['significant']:
            relation = 'same' if a['direction'] == b['direction'] else 'opposite'
        else:
            relation = 'undetermined'  # en az bir eğilim anlamlı değil; yön karşılaştırılmaz
        result.update({'direction_a': a['direction'], 'direction_b': b['direction'],
                       'direction_relation': relation,
                       'ci_a': [a['ci_low'], a['ci_high']], 'ci_b': [b['ci_low'], b['ci_high']],
                       'ci_overlap': max(a['ci_low'], b['ci_low']) <= min(a['ci_high'], b['ci_high'])})
    else:
        recent_a, recent_b = a['recent'], b['recent']
        both = recent_a['status'] == 'ok' and recent_b['status'] == 'ok'
        result.update({'n_a': a['n_months'], 'n_b': b['n_months'],
                       'recent_a': recent_a.get('value'), 'recent_b': recent_b.get('value'),
                       'recent_difference_a_minus_b':
                           _round(recent_a['value'] - recent_b['value']) if both else None})
    return result


def compare_sites(a: dict, b: dict) -> dict:
    """İki alan analizini özellik bazında karşılaştırır. Tek bir benzerlik puanı üretmez.

    İki analiz aynı konfigürasyonla üretildiği için dönem, referans ve yöntem aynıdır.
    """
    site_a, site_b = a['site']['id'], b['site']['id']
    features = [_compare_feature(fa, fb, site_a, site_b, a['site']['name'], b['site']['name'])
                for fa, fb in zip(a['fingerprint']['features'], b['fingerprint']['features'])]
    return {
        'id': f'compare:{site_a}:{site_b}', 'same_site': site_a == site_b,
        'period': a['period'], 'reference': a['reference'], 'method': a['method'],
        'a': a, 'b': b, 'features': features,
        'notes': NOTES + [
            'Güven aralıklarının örtüşmesi iki eğilimin eşit olduğunu, örtüşmemesi de farkın kesin olduğunu '
            'kanıtlamaz; yalnızca belirsizliklerin birbirine göre konumunu gösterir.',
            'Özellikler ayrı ayrı sunulur; tek bir benzerlik puanı hesaplanmaz.'],
    }


CASE_PATTERNS = ('opposite_direction', 'intervals_separate', 'rate_gap', 'same_direction')
CASE_NOTES = [
    'Vaka taraması önceden tanımlı ölçütlerle yapılır: iki eğilim de anlamlıysa yönleri, güven '
    'aralıklarının örtüşmesi ve son dönem oranları arasındaki fark. Ölçütler konfigürasyondadır.',
    'Bir vaka, incelenmeye değer bir örüntüdür; neden ya da teşhis değildir.',
    'Vakalar ölçüt sırasıyla listelenir; önem ya da benzerlik puanı hesaplanmaz.',
    'Oran farklarının belirsizlik tahmini yoktur; son dönem penceresi kısadır ve birkaç aylık fark '
    'rastlantısal olabilir.',
]


def _case_pattern(feature: dict, min_rate_difference: float) -> str | None:
    if feature['kind'] == 'trend':
        if feature['direction_relation'] == 'opposite':
            return 'opposite_direction'
        if not feature['ci_overlap']:
            return 'intervals_separate'
        return 'same_direction' if feature['direction_relation'] == 'same' else None
    difference = feature['recent_difference_a_minus_b']
    return 'rate_gap' if difference is not None and abs(difference) >= min_rate_difference else None


def find_cases(analyses: list[dict], config: dict) -> dict:
    """Tüm alan çiftlerini özellik bazında tarar; benzer ve ayrışan örüntüleri vaka olarak listeler.

    Yalnızca iki tarafta da sonucu olan özellikler değerlendirilir. Tek bir puan üretilmez.
    """
    settings = config['cases']
    cases, pairs, evaluated, skipped = [], 0, 0, 0
    for index, a in enumerate(analyses):
        for b in analyses[index + 1:]:
            pairs += 1
            for feature in compare_sites(a, b)['features']:
                if feature['status'] != 'ok':
                    skipped += 1
                    continue
                evaluated += 1
                pattern = _case_pattern(feature, settings['min_recent_rate_difference'])
                if pattern is None:
                    continue
                cases.append({
                    **{key: value for key, value in feature.items() if key not in ('id', 'status')},
                    'id': f'case:{a["site"]["id"]}:{b["site"]["id"]}:{feature["key"]}',
                    'kind': 'similar' if pattern == 'same_direction' else 'diverging',
                    'feature_kind': feature['kind'], 'pattern': pattern, 'comparison_id': feature['id'],
                    'site_a': {'id': a['site']['id'], 'name': a['site']['name']},
                    'site_b': {'id': b['site']['id'], 'name': b['site']['name']},
                })
    cases.sort(key=lambda case: CASE_PATTERNS.index(case['pattern']))
    period = analyses[0]['period'] if analyses else config['period']
    by_kind = {kind: [case for case in cases if case['kind'] == kind] for kind in ('diverging', 'similar')}
    limit = settings['max_cases_per_kind']
    return {
        'id': 'cases', 'period': period,
        'reference': {'start_year': config['reference']['start_year'], 'end_year': config['reference']['end_year']},
        'criteria': settings, 'sites_screened': len(analyses), 'pairs_screened': pairs,
        'features_evaluated': evaluated, 'features_skipped_insufficient_data': skipped,
        'total_diverging': len(by_kind['diverging']), 'total_similar': len(by_kind['similar']),
        'cases': by_kind['diverging'][:limit] + by_kind['similar'][:limit], 'notes': CASE_NOTES,
    }
