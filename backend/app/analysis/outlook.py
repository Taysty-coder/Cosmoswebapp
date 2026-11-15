"""A bounded continuation of an already validated temperature trend.

This is a conditional difference between two points on the fitted trend, not a
forecast of an observation. Its interval carries only the existing slope's
HAC/Bonferroni uncertainty; no residual/weather or model-structure uncertainty
is added or implied. No new model is fitted and no missing data is filled.
"""
import math

from .core import insufficient

MAX_HORIZON_YEARS = 5


def temperature_outlook(analysis: dict, target_year: int, variable: str = 'T2M') -> dict:
    anchor = analysis['period']['end_year']
    horizon = target_year - anchor
    if not 1 <= horizon <= MAX_HORIZON_YEARS:
        raise ValueError(f'Hedef yıl {anchor + 1}–{anchor + MAX_HORIZON_YEARS} aralığında olmalı.')
    base = {'variable': variable, 'target_year': target_year, 'anchor_year': anchor,
            'horizon_years': horizon, 'kind': 'conditional_trend_continuation'}
    if variable != 'T2M':
        return {**base, **insufficient(
            'unsupported_outlook',
            'Bu değişken için doğrulanmış bir gelecek modeli yok. Yağışın ve bitki örtüsünün '
            'geçmiş eğilimini geleceğe uzatarak sayısal tahmin üretmiyoruz. '
            'Gelecek değerlendirmesi için uygun model, daha uzun gözlem ve bağımsız doğrulama gerekir.')}
    item = analysis['variables']['T2M']
    trend = item['trend']
    if trend['status'] != 'ok':
        return {**base, **insufficient('trend_unavailable',
            'Sıcaklık eğilimi mevcut veri kalite koşullarını karşılamıyor. ' + trend.get('message', ''))}
    if not trend['significant']:
        return {**base, **insufficient('trend_not_established',
            'Düzeltilmiş anlamlılık testinde sıcaklık eğilimi saptanmadı; sayısal gelecek '
            'senaryosu üretilmedi. Bu sonuç sıcaklığın değişmeyeceği anlamına gelmez.')}
    if trend['period']['end_year'] != anchor or item['coverage']['last_valid'] != f'{anchor}-12':
        return {**base, **insufficient('stale_anchor',
            'Tarihsel dönemin sonuna kadar tam sıcaklık verisi bulunmadığından senaryo üretilmedi.')}
    numbers = [trend[key] for key in ('slope_per_decade', 'ci_low', 'ci_high')]
    if not all(math.isfinite(value) for value in numbers) or not numbers[1] <= numbers[0] <= numbers[2]:
        return {**base, **insufficient('invalid_interval', 'Eğim belirsizliği geçerli değil.')}
    factor = horizon / 10
    return {**base, 'status': 'ok', 'unit': '°C', 'period': trend['period'],
            'n_years': trend['n_years'], 'confidence': trend['confidence'],
            'change': round(numbers[0] * factor, 5),
            'low': round(numbers[1] * factor, 5), 'high': round(numbers[2] * factor, 5),
            'method': 'Geçmiş OLS/HAC eğimi × yıl farkı; mevcut Bonferroni düzeltmesi korunur.',
            'assumption': 'Geçmiş sıcaklık eğiliminin aynı doğrusal hızla devam ettiği varsayılır.',
            'interval_note': 'Yalnızca eğim belirsizliğidir; gelecek gözlem/tahmin aralığı değildir.',
            'scope': 'Seçili NASA POWER örnek hücresi; il/ilçe ortalaması değildir.'}
