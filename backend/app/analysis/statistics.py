"""Production inference policy and descriptive monthly relationships."""
from collections import Counter

import numpy as np
from scipy import stats
import statsmodels.api as sm

from .core import insufficient


def annual_trend(annual, config):
    # Complete calendar years prevent changing month composition in annual estimates.
    valid = [a for a in annual if a['mean'] is not None and a['n_months'] == 12]
    if len(valid) < config['min_years']:
        return insufficient('too_few_complete_years', 'Eğilim için yeterli tam takvim yılı yok.',
                            available_years=len(valid), required_years=config['min_years'])
    years = np.array([a['year'] for a in valid], dtype=float)
    if not np.all(np.diff(years) == 1):
        return insufficient('nonconsecutive_years', 'HAC hesabı için ardışık tam yıllar gerekir; eksik yıllar doldurulmadı.')
    values = np.array([a['mean'] for a in valid], dtype=float)
    if not np.all(np.isfinite(values)):
        return insufficient('invalid_values', 'Sonlu olmayan yıllık değer var.')
    x = sm.add_constant(years-years.mean())
    fit = sm.OLS(values, x).fit(cov_type='HAC', cov_kwds={
        'maxlags': config['hac_lags'], 'use_correction': True}, use_t=True)
    slope = float(fit.params[1])
    family = config['test_family_size']
    if np.ptp(values) < 1e-12:
        slope, raw_p, low, high = 0., 1., 0., 0.
    else:
        raw_p = float(fit.pvalues[1])
        low, high = map(float, fit.conf_int(alpha=(1-config['confidence'])/family)[1])
    p = min(1., raw_p*family)
    if not all(np.isfinite(v) for v in (slope, p, low, high)):
        return insufficient('degenerate_fit', 'Belirsizlik hesabı tanımlanamadı.')
    significant = p < config['alpha']
    residuals = fit.resid
    lag1 = (float(np.corrcoef(residuals[:-1], residuals[1:])[0, 1])
            if min(np.std(residuals[:-1]), np.std(residuals[1:])) > 1e-10 else None)
    line = []
    for year in years:
        delta = year-years.mean()
        edges = [float(fit.params[0]+b*delta) for b in (low, high)]
        line.append({'year': int(year), 'value': float(fit.params[0]+slope*delta),
                     'low': min(edges), 'high': max(edges)})
    return {'status': 'ok', 'slope_per_decade': slope*10, 'ci_low': low*10, 'ci_high': high*10,
            'confidence': config['confidence'], 'p_value': p, 'p_value_raw': raw_p,
            'alpha': config['alpha'], 'significant': significant,
            'direction': ('increasing' if slope > 0 else 'decreasing') if significant else 'not_significant',
            'tau': 0. if np.ptp(values) < 1e-12 else float(stats.kendalltau(years, values).statistic),
            'n_years': len(valid), 'n_months': 12*len(valid),
            'period': {'start_year': int(years[0]), 'end_year': int(years[-1])}, 'line': line,
            'residual_lag1': lag1, 'hac_lags': config['hac_lags'],
            'inference': f'Yaklaşık HAC-t. {family} planlanan test için Bonferroni düzeltmeli p değeri ve aile güven aralığı.',
            'band_note': 'Bant yalnızca eğim belirsizliği; tahmin/gözlem bandı değildir.'}


def relationship(a, b, config):
    keys = sorted(k for k in a.keys() & b.keys() if np.isfinite(a[k]) and np.isfinite(b[k]))
    counts = Counter(m for _, m in keys)
    base = {'n_months': len(keys), 'months': [f'{y:04d}-{m:02d}' for y, m in keys],
            'samples_per_calendar_month': [counts[m] for m in range(1, 13)],
            'required_months': config['min_months'],
            'required_per_calendar_month': config['min_per_calendar_month'],
            'underrepresented_calendar_months': [m for m in range(1, 13) if counts[m] < config['min_per_calendar_month']],
            'period': {'start': f'{keys[0][0]:04d}-{keys[0][1]:02d}',
                       'end': f'{keys[-1][0]:04d}-{keys[-1][1]:02d}'} if keys else None,
            'inference': 'Betimleyici katsayı; p-değeri veya anlamlılık iddiası yok. Nedensellik göstermez.'}
    if len(keys) < config['min_months'] or min(base['samples_per_calendar_month']) < config['min_per_calendar_month']:
        return {**base, **insufficient('too_few_common_months',
            f'En az {config["min_months"]} ortak ay ve her takvim ayında {config["min_per_calendar_month"]} gözlem gerekir; '
            f'{len(keys)} ortak ay var. Yetersiz takvim ayları: '
            + (', '.join(map(str, base['underrepresented_calendar_months'])) or 'yok') + '.')}
    t = np.array([y*12+m for y, m in keys], dtype=float)
    # Fit month indicators and linear time jointly on exactly the same valid months.
    design = np.column_stack([np.ones(len(keys)), (t-t.mean())/12] +
                             [np.array([m == month for _, m in keys], float) for month in range(2, 13)])
    residuals = []
    for series in (a, b):
        values = np.array([series[k] for k in keys])
        residual = values-design @ np.linalg.lstsq(design, values, rcond=None)[0]
        if np.linalg.norm(residual) <= 1e-10*max(1., np.linalg.norm(values)):
            return {**base, **insufficient('constant_residual', 'Mevsimsellik ve eğilim çıkarılınca değişkenlik kalmadı.')}
        residuals.append(residual)
    return {**base, 'status': 'ok', 'coefficient': float(np.corrcoef(*residuals)[0, 1]),
            'period': {'start': base['months'][0], 'end': base['months'][-1]},
            'method': 'Takvim ayı göstergeleri ve doğrusal zaman regresyonu artıklarında Pearson r.',
            'unit': 'birimsiz'}
