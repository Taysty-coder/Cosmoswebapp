"""Descriptive NDVI summaries for the configured recent observation window."""
from collections import Counter
from statistics import mean

import numpy as np

from .core import Series, insufficient

# Seasonal profile pools each calendar month across the observation window.
SEASONS = {'winter': (12, 1, 2), 'spring': (3, 4, 5), 'summer': (6, 7, 8), 'autumn': (9, 10, 11)}


def summarize_recent(series: Series, start: int, end: int, policy: dict) -> dict:
    years = range(start, end + 1)
    months = range(1, 13)
    counts = Counter(month for _, month in series)
    monthly = {month: [value for (_, m), value in series.items() if month == m] for month in months}
    minimum = policy['min_years_per_calendar_month']
    normals = {month: mean(values) for month, values in monthly.items() if len(values) >= minimum}
    annual = []
    for year in years:
        values = [series[year, month] for month in months if (year, month) in series]
        paired = [series[year, month] - series[year - 1, month] for month in months
                  if year > start and (year, month) in series and (year - 1, month) in series]
        annual.append({'year': year, 'n_months': len(values),
                       'mean': round(mean(values), 5) if len(values) == 12 else None,
                       'paired_months': len(paired),
                       'change_from_previous': round(mean(paired), 5)
                       if len(paired) >= policy['min_paired_months'] else None})
    seasonal = [
        {'season': season, 'n_months': sum(counts[m] for m in group),
         'mean': round(mean(normals[m] for m in group), 5) if all(m in normals for m in group) else None}
        for season, group in SEASONS.items()
    ]
    keys = sorted(series)
    coverage = len(keys) / (len(years) * 12)
    trend = insufficient(
        'short_coverage',
        f'Kısa dönem eğimi için en az {policy["min_months"]} geçerli ay ve her takvim ayında en az {minimum} yıl gerekir.',
    )
    if len(keys) >= policy['min_months'] and len(normals) == 12:
        # Fit time and calendar-month indicators jointly; do not interpolate gaps.
        t = np.array([year + (month - 1) / 12 for year, month in keys])
        design = np.column_stack([np.ones(len(keys)), t - t.mean()] +
                                 [np.array([m == month for _, m in keys], float) for month in range(2, 13)])
        values = np.array([series[key] for key in keys])
        fit, _, rank, _ = np.linalg.lstsq(design, values, rcond=None)
        if rank == design.shape[1]:
            trend = {'status': 'ok', 'slope_per_year': round(float(fit[1]), 5)}

    return {
        'period': {'start_year': start, 'end_year': end},
        'coverage_fraction': round(coverage, 6),
        'period_mean': round(mean(normals.values()), 5) if len(normals) == 12 else None,
        'monthly_counts': [counts[month] for month in months],
        'annual': annual, 'seasonal': seasonal, 'trend': trend,
        'min_paired_months': policy['min_paired_months'],
        'min_years_per_calendar_month': minimum,
    }
