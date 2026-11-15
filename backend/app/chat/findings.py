"""Analiz sonuçlarını ASTRA için kısa, kimlikli bulgulara çevirir.

Her bulgunun `summary` metnini Python yazar; arayüzdeki kanıt çipleri sayıyı buradan okur,
modelin metninden değil. Aylık nokta serileri modele gönderilmez.
"""

DIRECTIONS = {'increasing': 'anlamlı artış eğilimi', 'decreasing': 'anlamlı azalış eğilimi',
              'not_significant': 'anlamlı eğilim saptanmadı (bu, değişim olmadığı anlamına gelmez)'}
SHORT_DIRECTIONS = {'increasing': 'anlamlı artış', 'decreasing': 'anlamlı azalış', 'not_significant': 'anlamlı değil'}
RELATIONS = {'same': 'iki eğilim de anlamlı ve aynı yönde', 'opposite': 'iki eğilim de anlamlı ve zıt yönde',
             'undetermined': 'en az bir eğilim anlamlı değil; yön karşılaştırılmaz'}
PATTERNS = {'opposite_direction': 'Zıt yönlü eğilim', 'intervals_separate': 'Güven aralıkları ayrışıyor',
            'rate_gap': 'Son dönem oranları ayrışıyor', 'same_direction': 'Aynı yönlü eğilim'}


def _digits(*values: float) -> int:
    size = max((abs(v) for v in values if v is not None), default=0)
    return 3 if 0 < size < 0.1 else 2


def number(value: float, digits: int = 2, signed: bool = False) -> str:
    rounded = round(value, digits) + 0.0  # -0.0 → 0.0
    text = f'{abs(rounded):.{digits}f}'.replace('.', ',')
    if rounded < 0:
        return '−' + text
    return '+' + text if signed and rounded > 0 else text


def percent(rate: float) -> str:
    return '%' + number(rate * 100, 1)


def _years(period: dict) -> str:
    return f'{period["start_year"]}–{period["end_year"]}'


def _p(value: float) -> str:
    return 'p < 0,001' if value < 0.001 else f'p = {number(value, 3)}'


def _problem(item: dict) -> str:
    return 'Veri yetersiz: ' + item.get('message', 'sonuç üretilemedi.')


def _rate_window(window: dict) -> str:
    if window.get('status') != 'ok':
        return 'veri yetersiz'
    return f'{percent(window["value"])} ({window["n_flagged"]}/{window["n_months"]} ay, {_years(window["period"])})'


def feature_finding(site: dict, feature: dict) -> dict:
    """Parmak izi özelliği (eğilim ya da oran) → bulgu."""
    finding = {'id': feature['id'], 'kind': feature['kind'], 'title': f'{feature["label"]} · {site["name"]}',
               'site': site['id'], 'variables': feature['variables'], 'unit': feature['unit'],
               'status': feature['status']}
    if feature['status'] != 'ok':
        return {**finding, 'summary': _problem(feature)}
    if feature['kind'] == 'trend':
        digits = _digits(feature['ci_low'], feature['ci_high'])
        summary = (f'{number(feature["value"], digits, True)} {feature["unit"]} '
                   f'(%{round(feature["confidence"] * 100)} güven aralığı {number(feature["ci_low"], digits, True)} … '
                   f'{number(feature["ci_high"], digits, True)}; {_p(feature["p_value"])}); '
                   f'{DIRECTIONS[feature["direction"]]}; {_years(feature["period"])}, {feature["n_years"]} yıl')
        keys = ('value', 'ci_low', 'ci_high', 'confidence', 'p_value', 'significant', 'direction', 'n_years', 'period')
        return {**finding, **{key: feature[key] for key in keys}, 'summary': summary}
    expected = (feature.get('threshold') or {}).get('expected_in_reference')
    summary = f'Tüm dönem {_rate_window(feature)}; son dönem {_rate_window(feature["recent"])}'
    if expected is not None:
        summary += f'; referans dönemde tanım gereği beklenen yaklaşık {percent(expected)}'
    return {**finding, 'value': feature['value'], 'n_flagged': feature['n_flagged'], 'n_months': feature['n_months'],
            'period': feature['period'], 'recent': feature['recent'], 'expected_in_reference': expected,
            'summary': summary}


def _pair_summary(item: dict, name_a: str, name_b: str) -> str:
    """Karşılaştırma özelliği ve vaka aynı alanları taşır; ikisinin de metnini bu üretir."""
    if item.get('feature_kind', item['kind']) == 'trend':
        digits = _digits(*item['ci_a'], *item['ci_b'])
        overlap = 'örtüşüyor' if item['ci_overlap'] else 'örtüşmüyor'
        side_a, side_b = SHORT_DIRECTIONS[item['direction_a']], SHORT_DIRECTIONS[item['direction_b']]
        return (f'{name_a}: {number(item["a"], digits, True)} ({side_a}); '
                f'{name_b}: {number(item["b"], digits, True)} ({side_b}); birim {item["unit"]}; fark (A−B) {number(item["difference_a_minus_b"], digits, True)}; '
                f'{RELATIONS[item["direction_relation"]]}; güven aralıkları {overlap}')
    summary = f'Tüm dönem {name_a}: {percent(item["a"])}; {name_b}: {percent(item["b"])}'
    if item['recent_difference_a_minus_b'] is not None:
        summary += (f'; son dönem {percent(item["recent_a"])} ve {percent(item["recent_b"])} '
                    f'(fark {number(item["recent_difference_a_minus_b"] * 100, 1, True)} yüzde puanı)')
    return summary


def comparison_finding(comparison: dict, feature: dict) -> dict:
    name_a, name_b = comparison['a']['site']['name'], comparison['b']['site']['name']
    finding = {'id': feature['id'], 'kind': 'comparison', 'title': f'{feature["label"]} · {name_a} ↔ {name_b}',
               'feature_kind': feature['kind'], 'unit': feature['unit'], 'status': feature['status'],
               'evidence': [feature['a_id'], feature['b_id']]}
    if feature['status'] != 'ok':
        return {**finding, 'summary': _problem(feature)}
    extra = {key: value for key, value in feature.items() if key not in ('id', 'kind', 'label', 'key', 'a_id', 'b_id')}
    return {**finding, **extra, 'summary': _pair_summary(feature, name_a, name_b)}


def case_finding(case: dict) -> dict:
    name_a, name_b = case['site_a']['name'], case['site_b']['name']
    extra = {key: value for key, value in case.items() if key not in ('label', 'key', 'a_id', 'b_id')}
    return {**extra, 'kind': 'case', 'case_kind': case['kind'], 'title': f'{PATTERNS[case["pattern"]]}: {case["label"]} · {name_a} ↔ {name_b}',
            'evidence': [case['a_id'], case['b_id']],
            'summary': _pair_summary(case, name_a, name_b)}


def relationship_finding(site: dict, item: dict) -> dict:
    labels = {'T2M': 'Sıcaklık', 'PRECTOTCORR': 'Yağış', 'NDVI': 'NDVI'}
    metadata = {k: v for k, v in item.items() if k not in ('months', 'samples_per_calendar_month')}
    finding = {**metadata, 'kind': 'relationship', 'site': site['id'],
               'title': ' ↔ '.join(labels[v] for v in item['variables']) + ' · ' + site['name']}
    if item['status'] != 'ok':
        return {**finding, 'summary': _problem(item)}
    summary = (f'Mevsimsellik ve doğrusal eğilim çıkarılmış Pearson r = {number(item["coefficient"], 3)} '
               f'(birimsiz); {item["period"]["start"]}–{item["period"]["end"]}, '
               f'{item["n_months"]} ortak geçerli ay. Betimleyici ilişki; p-değeri ve güven aralığı '
               'hesaplanmadı, anlamlılık veya nedensellik sonucu değildir. '
               f'Mekânsal destek: {item["spatial_support"]}. Kaynak: {"; ".join(item["sources"])}.')
    return {**finding, 'summary': summary}


def recent_vegetation_finding(site: dict, item: dict) -> dict | None:
    """Recent NDVI observations remain usable when the long-term reference is absent."""
    recent = item.get('recent_ndvi')
    if recent is None:
        return None
    coverage = item['coverage']
    summary = (f'{_years(recent["period"])} döneminde {coverage["expected_months"]} ayın '
               f'{coverage["valid_months"]} ayında geçerli NDVI verisi var; '
               f'{coverage["expected_months"] - coverage["valid_months"]} ay boş bırakıldı. ')
    if recent['period_mean'] is not None:
        summary += (f'Takvim ayları eşit ağırlıklı dönem ortalaması '
                    f'{number(recent["period_mean"], 3)} NDVI (birimsiz). ')
    if recent['trend']['status'] == 'ok':
        summary += (f'Takvim ayı etkileri çıkarılmış kısa dönem eğimi '
                    f'{number(recent["trend"]["slope_per_year"], 5, True)} NDVI/yıl. '
                    'Bu eğim betimleyicidir; anlamlılık testi, güven aralığı veya gelecek tahmini değildir. ')
    else:
        summary += 'Kısa dönem eğimi için veri kapsamı yetersiz. '
    summary += ('MODIS Terra MOD13Q1, nokta çevresindeki küçük piksel penceresi; '
                'ilçe ortalaması veya bitki örtüsü yüzdesi değildir. '
                'Uzun dönem referansının eksikliği bu yakın dönem gözlemlerini yok saydırmaz.')
    return {'id': f'recent:{site["id"]}:NDVI', 'kind': 'observation',
            'title': f'Yakın dönem NDVI · {site["name"]}', 'status': 'ok',
            'site': site['id'], 'period': recent['period'], 'summary': summary}


def outlook_finding(site: dict, outlook: dict) -> dict:
    finding = {'id': f'outlook:{site["id"]}:{outlook["variable"]}:{outlook["target_year"]}',
               'kind': 'outlook', 'title': f'Koşullu gelecek değerlendirmesi · {site["name"]}',
               **outlook}
    # Keep the public evidence type separate from the computation's method label.
    finding['kind'] = 'outlook'
    if outlook['status'] != 'ok':
        return {**finding, 'summary': 'Sayısal senaryo üretilmedi: ' + outlook['message']}
    summary = (f'{_years(outlook["period"])} dönemindeki {outlook["n_years"]} tam yıldan hesaplanan '
               f'sıcaklık eğilimi aynı hızla sürerse, {outlook["anchor_year"]} yılının eğilim düzeyine göre '
               f'{outlook["target_year"]} koşullu farkı {number(outlook["change"], 3, True)} °C; '
               f'eğim belirsizliğinden taşınan %{round(outlook["confidence"] * 100)} aile güven aralığı '
               f'{number(outlook["low"], 3, True)} … {number(outlook["high"], 3, True)} °C. '
               'OLS/HAC ve Bonferroni düzeltmesi korunur. Bu aralık gelecek gözlemin tahmin aralığı değildir; '
               'doğal değişkenlik ve eğilimin değişmesi kapsanmaz. Mutlak sıcaklık, hava tahmini veya '
               'iklim modeli projeksiyonu değildir. NASA POWER örnek hücresine ait koşullu senaryodur; '
               'il/ilçe ortalaması değildir.')
    return {**finding, 'summary': summary}


def public(finding: dict) -> dict:
    """Arayüze giden biçim: kimlik, tür, başlık ve Python'ın yazdığı özet."""
    return {key: finding[key] for key in ('id', 'kind', 'title', 'summary')}
