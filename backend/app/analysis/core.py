"""Saf analiz fonksiyonları. Girdi yalnızca sayılardır; dosya, ağ ya da LLM yoktur.

Seri, `{(yıl, ay): değer}` sözlüğüdür ve yalnızca geçerli gözlemleri içerir. Eksik ay
sözlükte hiç yer almaz: sıfırla doldurma ve aradeğerleme yapılmaz.
"""
import math
from collections import Counter
from statistics import NormalDist

import numpy as np
from scipy import stats

Series = dict[tuple[int, int], float]
Flags = dict[tuple[int, int], bool]

# Kayan nokta gürültüsü (ör. 1e-16) sahte bir artış/azalış sırası üretmesin.
_DECIMALS = 9


def insufficient(reason: str, message: str, **details) -> dict:
    """Sonuç üretilmediğini söyleyen kayıt. Sayısal bulgu alanı içermez."""
    return {'status': 'insufficient_data', 'reason': reason, 'message': message, **details}


def climatology(series: Series, ref_start: int, ref_end: int, min_years: int) -> dict[int, dict]:
    """Takvim ayı başına referans dönem ortalaması. Örnek sayısı eşiğin altındaysa ortalama None."""
    result = {}
    for month in range(1, 13):
        values = [series[(year, month)] for year in range(ref_start, ref_end + 1) if (year, month) in series]
        result[month] = {'month': month, 'n': len(values),
                         'mean': float(np.mean(values)) if len(values) >= min_years else None}
    return result


def anomalies(series: Series, clim: dict[int, dict], start_year: int, end_year: int) -> list[dict]:
    """Her ay için değer eksi aynı takvim ayının referans ortalaması. Hesaplanamayan ay None kalır."""
    points = []
    for year in range(start_year, end_year + 1):
        for month in range(1, 13):
            value = series.get((year, month))
            mean = clim[month]['mean']
            points.append({'year': year, 'month': month, 'value': value,
                           'anomaly': None if value is None or mean is None else value - mean})
    return points


def annual_means(points: list[dict], min_months: int) -> list[dict]:
    """Yıllık ortalama sapma. Yılda `min_months` aydan az geçerli sapma varsa o yıl None."""
    by_year: dict[int, list[float]] = {}
    for point in points:
        bucket = by_year.setdefault(point['year'], [])
        if point['anomaly'] is not None:
            bucket.append(point['anomaly'])
    return [{'year': year, 'n_months': len(values),
             'mean': float(np.mean(values)) if len(values) >= min_months else None}
            for year, values in sorted(by_year.items())]


def mann_kendall(values: list[float]) -> dict:
    """Mann–Kendall eğilim testi: bağ düzeltmeli varyans, süreklilik düzeltmeli normal yaklaşım."""
    data = [round(float(v), _DECIMALS) for v in values]
    n = len(data)
    s = sum((data[j] > data[i]) - (data[j] < data[i]) for i in range(n - 1) for j in range(i + 1, n))
    ties = sum(t * (t - 1) * (2 * t + 5) for t in Counter(data).values() if t > 1)
    variance = (n * (n - 1) * (2 * n + 5) - ties) / 18
    if variance <= 0 or s == 0:
        z = 0.0
    else:
        z = (s - 1) / math.sqrt(variance) if s > 0 else (s + 1) / math.sqrt(variance)
    pairs = n * (n - 1) / 2
    return {'s': s, 'tau': s / pairs if pairs else 0.0, 'z': z,
            'p_value': 2 * (1 - NormalDist().cdf(abs(z)))}


def trend(annual: list[dict], min_years: int, confidence: float, alpha: float) -> dict:
    """Yıllık ortalama sapmalarda Theil–Sen eğimi (10 yıl başına), güven aralığı ve Mann–Kendall.

    Yeterli yıl yoksa sonuç üretmez. Anlamlı bulunmayan eğilim `not_significant` olarak
    işaretlenir; bu "değişim yok" demek değildir.
    """
    valid = [(item['year'], item['mean']) for item in annual if item['mean'] is not None]
    if len(valid) < min_years:
        return insufficient('too_few_years',
                            f'Eğilim için en az {min_years} geçerli yıl gerekir; {len(valid)} yıl var.',
                            required_years=min_years, available_years=len(valid))
    years = np.array([year for year, _ in valid], dtype=float)
    values = np.array([round(value, _DECIMALS) for _, value in valid], dtype=float)
    slope, _intercept, low, high = stats.theilslopes(values, years, alpha=confidence)
    test = mann_kendall(list(values))
    significant = test['p_value'] < alpha
    direction = 'not_significant'
    if significant and slope != 0:
        direction = 'increasing' if slope > 0 else 'decreasing'
    # Theil–Sen doğrusu (medyan yıl, medyan değer) noktasından geçer; bant eğim aralığını gösterir.
    pivot_x, pivot_y = float(np.median(years)), float(np.median(values))
    line = []
    for year in range(int(years[0]), int(years[-1]) + 1):
        edges = [pivot_y + bound * (year - pivot_x) for bound in (low, high)]
        line.append({'year': year, 'value': pivot_y + slope * (year - pivot_x),
                     'low': min(edges), 'high': max(edges)})
    return {'status': 'ok', 'slope_per_decade': float(slope) * 10, 'ci_low': float(low) * 10,
            'ci_high': float(high) * 10, 'confidence': confidence, 'p_value': test['p_value'],
            'tau': test['tau'], 'alpha': alpha, 'significant': significant, 'direction': direction,
            'n_years': len(valid), 'n_months': sum(a['n_months'] for a in annual if a['mean'] is not None),
            'period': {'start_year': int(years[0]), 'end_year': int(years[-1])}, 'line': line}


def percentile_thresholds(series: Series, ref_start: int, ref_end: int, percentile: float,
                          min_years: int) -> dict[int, float | None]:
    """Takvim ayı başına referans dönem yüzdeliği (doğrusal aradeğerli). Örnek azsa None."""
    result: dict[int, float | None] = {}
    for month in range(1, 13):
        values = [series[(year, month)] for year in range(ref_start, ref_end + 1) if (year, month) in series]
        result[month] = float(np.percentile(values, percentile)) if len(values) >= min_years else None
    return result


def event_flags(series: Series, thresholds: dict[int, float | None], direction: str) -> Flags:
    """Eşiği kesin olarak aşan ayları işaretler; eşiğe eşit değer sayılmaz.

    Yalnızca hem değeri hem eşiği olan aylar değerlendirilir; diğerleri sonuçta yer almaz.
    """
    if direction not in ('above', 'below'):
        raise ValueError(f'Bilinmeyen eşik yönü: {direction}')
    flags: Flags = {}
    for (year, month), value in series.items():
        threshold = thresholds[month]
        if threshold is None:
            continue
        flags[(year, month)] = value > threshold if direction == 'above' else value < threshold
    return flags


def joint_flags(*flag_sets: Flags) -> Flags:
    """Tüm olayların değerlendirilebildiği aylarda hepsinin birlikte görülmesi."""
    common = set(flag_sets[0]).intersection(*flag_sets[1:])
    return {key: all(flags[key] for flags in flag_sets) for key in common}


def event_rate(flags: Flags, start_year: int, end_year: int, min_fraction: float) -> dict:
    """Pencerede işaretli ayların değerlendirilebilen aylara oranı. Kapsam yetersizse sonuç yok."""
    expected = (end_year - start_year + 1) * 12
    window = [flag for (year, _), flag in flags.items() if start_year <= year <= end_year]
    required = math.ceil(min_fraction * expected)
    period = {'start_year': start_year, 'end_year': end_year}
    if not window or len(window) < required:
        return insufficient('too_few_months',
                            f'{start_year}–{end_year} için en az {required} değerlendirilebilir ay gerekir; '
                            f'{len(window)} ay var.',
                            required_months=required, available_months=len(window), period=period)
    return {'status': 'ok', 'value': sum(window) / len(window), 'n_flagged': sum(window),
            'n_months': len(window), 'period': period}
