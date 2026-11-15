"""Kalite raporu: beklenen/gelen ay sayısı, eksikler, tekrarlar, düşük kaliteli dönemler, ortak dönem."""
from collections import Counter, defaultdict
from datetime import datetime, timezone
import math

from .sources.base import Row

MONTHS_TR = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara']


def ym(year: int, month: int) -> str:
    return f'{year:04d}-{month:02d}'


def variable_info(config: dict) -> dict:
    info = {name: {'unit': meta['unit'], 'source': config['power']['source_label'],
                   'aggregation': meta['aggregation']} for name, meta in config['power']['parameters'].items()}
    for name in config['modis']['bands']:
        info[name] = {'unit': config['modis']['unit'], 'source': config['modis']['source_label'],
                      'aggregation': config['modis']['monthly_method']}
    return info


def build_report(rows: list[Row], sites: list[dict], config: dict, start_year: int, end_year: int,
                 duplicates: dict | None = None, failures: list | None = None,
                 modis_details: dict | None = None) -> dict:
    expected = [ym(year, month) for year in range(start_year, end_year + 1) for month in range(1, 13)]
    variables = variable_info(config)
    grouped: dict[tuple[str, str], list[Row]] = defaultdict(list)
    for row in rows:
        grouped[(row.site, row.variable)].append(row)

    coverage = []
    valid_month_sets = []
    for site in sites:
        for variable, info in variables.items():
            period = config['modis'].get('period') if variable in config['modis']['bands'] else None
            variable_expected = ([ym(year, month) for year in range(max(start_year, period['start_year']), min(end_year, period['end_year']) + 1)
                                  for month in range(1, 13)] if period else expected)
            series = [r for r in grouped.get((site['id'], variable), [])
                      if ym(r.year, r.month) in variable_expected]
            valid = sorted(ym(r.year, r.month) for r in series
                           if r.value is not None and math.isfinite(r.value) and r.flag == 'ok'
                           and r.unit == info['unit'] and r.source == info['source'])
            valid_set = set(valid)
            valid_month_sets.append(valid_set)
            qualities = [r.quality for r in series if r.quality is not None]
            coverage.append({
                'site': site['id'], 'variable': variable,
                'unit': sorted({r.unit for r in series}) or [info['unit']],
                'source': info['source'],
                'expected_months': len(variable_expected), 'rows': len(series), 'valid_months': len(valid_set),
                'missing_months': [m for m in variable_expected if m not in valid_set],
                'low_quality_months': sorted(ym(r.year, r.month) for r in series if r.flag == 'low_quality'),
                'first_valid': valid[0] if valid else None, 'last_valid': valid[-1] if valid else None,
                'mean_valid_pixel_fraction': round(sum(qualities) / len(qualities), 3) if qualities else None,
            })

    firsts = [c['first_valid'] for c in coverage]
    lasts = [c['last_valid'] for c in coverage]
    if firsts and all(firsts) and max(firsts) <= min(lasts):
        start, end = max(firsts), min(lasts)
        common = {'start': start, 'end': end,
                  'series_with_gaps_inside': sum(1 for c in coverage
                                                 if any(start <= m <= end for m in c['missing_months']))}
    else:
        common = {'start': None, 'end': None,
                  'reason': ('Geçerli serilerin ilk–son ay aralıkları kesişmiyor.' if firsts and all(firsts)
                             else 'En az bir alan/değişken için geçerli veri yok; ortak dönem tanımlanamadı.')}

    exact_common = sorted(set.intersection(*valid_month_sets)) if valid_month_sets else []
    common['valid_months'] = exact_common
    common['n_valid_months'] = len(exact_common)
    common['definition'] = 'Tüm yapılandırılmış alan/değişkenlerde geçerli ayların tam kesişimi; ilk–son aralık kesintisiz kapsam değildir.'

    modis = {}
    for site_id, details in (modis_details or {}).items():
        rejected = details.get('rejected_composites', [])
        by_month = Counter(int(item['date'][5:7]) for item in rejected if item['variable'] == 'NDVI')
        modis[site_id] = {'composites': details.get('composites', 0),
                          'rejected_ndvi_composites': sum(by_month.values()),
                          'rejected_ndvi_by_calendar_month': {str(m): by_month[m] for m in sorted(by_month)}}

    return {
        'generated_at': datetime.now(timezone.utc).isoformat(timespec='seconds'),
        'target_period': {'start': ym(start_year, 1), 'end': ym(end_year, 12), 'expected_months': len(expected)},
        'common_period': common,
        'modis_target_period': config['modis'].get('period', {'start_year': start_year, 'end_year': end_year}),
        'variables': variables,
        'coverage': coverage,
        'duplicates': duplicates or {},
        'failed_requests': failures or [],
        'modis_quality_filter': {key: config['modis'][key] for key in (
            'accepted_pixel_reliability', 'accepted_vi_quality_bits_0_1', 'min_valid_fraction',
            'km_above_below', 'km_left_right', 'monthly_method')},
        'modis_composites': modis,
        'notes': [
            'POWER değerleri MERRA-2 ızgara hücresini (½° × ⅝°) temsil eder; istasyon ölçümü değildir.',
            'PRECTOTCORR birimi mm/gün: aylık ortalama günlük yağış, aylık toplam değil.',
            'MODIS değeri nokta çevresindeki 250 m piksellerin kalite filtresinden geçenlerinin ortalamasıdır.',
            'Eksik aylar NULL olarak saklanır; sıfırla doldurma ya da aradeğerleme yapılmaz.',
        ],
    }


def render_markdown(report: dict) -> str:
    period, common = report['target_period'], report['common_period']
    lines = ['# Veri kalite raporu', '', f"Üretildi: {report['generated_at']}",
             f"Hedef dönem: {period['start']} – {period['end']} ({period['expected_months']} ay)"]
    if 'modis_target_period' in report:
        modis_period = report['modis_target_period']
        lines.append(f"MODIS hedefi: {modis_period['start_year']}–{modis_period['end_year']}; POWER dönemi korunur.")
    if common.get('start'):
        lines.append(f"Gerçek ortak dönem (tüm alan ve değişkenlerde ilk–son geçerli ay kesişimi): "
                     f"{common['start']} – {common['end']}; bu aralıkta içinde boşluk olan seri sayısı: "
                     f"{common['series_with_gaps_inside']}")
    else:
        lines.append(f"Gerçek ortak dönem: yok. {common.get('reason', '')}")
    lines.append(f"Tüm serilerde ortak geçerli ay sayısı: {common.get('n_valid_months', 0)}; "
                 'ilk–son tarih aralığı kesintisiz veri anlamına gelmez.')
    lines += ['', '| Alan | Değişken | Birim | Beklenen | Geçerli | Eksik | Düşük kalite | İlk | Son | Ort. geçerli piksel |',
              '|---|---|---|---|---|---|---|---|---|---|']
    for c in report['coverage']:
        fraction = '—' if c['mean_valid_pixel_fraction'] is None else f"{c['mean_valid_pixel_fraction']:.2f}"
        lines.append(f"| {c['site']} | {c['variable']} | {', '.join(c['unit'])} | {c['expected_months']} | "
                     f"{c['valid_months']} | {len(c['missing_months'])} | {len(c['low_quality_months'])} | "
                     f"{c['first_valid'] or '—'} | {c['last_valid'] or '—'} | {fraction} |")
    lines += ['', '## Tekrarlar', '']
    lines += [f'- {name}: {count}' for name, count in report['duplicates'].items()] or ['- Kayıt yok.']
    lines += ['', '## MODIS düşük kaliteli dönemler (NDVI, reddedilen 16 günlük kompozitler)', '']
    for site, info in report['modis_composites'].items():
        months = ', '.join(f'{MONTHS_TR[int(m) - 1]} {n}' for m, n in info['rejected_ndvi_by_calendar_month'].items())
        lines.append(f"- {site}: {info['rejected_ndvi_composites']} / {info['composites']} kompozit reddedildi"
                     + (f' ({months})' if months else ''))
    if not report['modis_composites']:
        lines.append('- MODIS verisi yok.')
    lines += ['', '## Başarısız istekler', '']
    lines += [f"- {f['source']} / {f['site']} / {f['request']}: {f['error']}" for f in report['failed_requests']] \
        or ['- Yok.']
    lines += ['', '## Notlar', ''] + [f'- {note}' for note in report['notes']]
    return '\n'.join(lines) + '\n'
