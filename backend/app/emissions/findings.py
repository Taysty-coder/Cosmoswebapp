"""Python-authored summaries for Gemini and UI evidence, using the same API results."""
from itertools import combinations
from app.chat.findings import number


def reduction_findings(result: dict) -> list[dict]:
    """Faz 4 azaltım senaryosu: sayılar service.reductions sonucundan, metin Python'dan."""
    metric, year = result['metric'], result['year']
    unit = 'milyon ton CO₂' if metric == 'co2' else 'ton CO₂/kişi'
    output = []
    for country in result['countries']:
        summary = f'{country["name"]}, {year}: '
        if country['value'] is None:
            summary += 'veri yok; senaryo üretilmedi.'
        else:
            summary += f'kayıtlı değer {number(country["value"], 3)} {unit}. ' + ' '.join(
                f'%{s["percent"]} azaltım: azaltılan {number(s["reduced"], 3)}, kalan {number(s["remaining"], 3)} {unit}.'
                for s in country['scenarios'])
        summary += (' Aritmetik senaryo; tahmin, hedef veya politika değerlendirmesi değildir, '
                    'sıcaklık etkisi hesaplanmaz. Kaynak değer: OWID / Global Carbon Budget.')
        output.append({'id': f'reduction:{country["iso"]}:{metric}:{year}', 'kind': 'emissions',
                       'title': f'Azaltım senaryosu · {country["name"]}', 'summary': summary,
                       'status': country['status']})
    return output


def findings(analysis: dict, focus_year: int | None = None):
    start, end = analysis['period']['start_year'], analysis['period']['end_year']
    year = end if focus_year is None else focus_year
    if not start <= year <= end:
        raise ValueError('İncelenen yıl seçili dönem içinde olmalı.')
    metric = analysis['metric']
    unit = 'milyon ton CO₂' if metric == 'co2' else 'ton CO₂/kişi'
    output, chosen = [], []
    for country in analysis['countries']:
        point = next(p for p in country['points'] if p['year'] == year)
        identifier = f'emissions:{country["iso"]}:{metric}:{start}:{end}:{year}'
        summary = f'{country["name"]}, {year}: '
        if point['value'] is None:
            summary += 'veri yok; değer veya değişim üretilmedi.'
        else:
            summary += f'{number(point["value"], 3)} {unit}. '
            summary += ('Önceki yıla göre değişim hesaplanamadı. ' if point['annual_change'] is None else
                        f'Önceki yıla göre fark {number(point["annual_change"], 3, True)} {unit}; ')
            if point['annual_change_pct'] is not None:
                summary += f'yüzdesel değişim %{number(point["annual_change_pct"], 2, True)}. '
            else:
                summary += 'Yıllık yüzde hesaplanamadı (eksik veya sıfır başlangıç). '
            change = country['period_change_pct']
            summary += (f'{start}–{end} dönem değişimi %{number(change, 2, True)}. ' if change is not None else
                        f'{start}–{end} dönem yüzdesi hesaplanamadı (eksik yıl veya sıfır başlangıç). ')
            chosen.append((country, point))
        summary += f'Kapsam: {country["n_years"]} geçerli yıl. Ülkesel CO₂, arazi kullanım değişimi hariç; OWID / Global Carbon Budget.'
        output.append({'id': identifier, 'kind': 'emissions', 'title': f'CO₂ · {country["name"]}',
                       'summary': summary, 'status': 'ok' if point['value'] is not None else 'insufficient_data'})
    for (a, pa), (b, pb) in combinations(chosen, 2):
        output.append({'id': f'emissions:compare:{a["iso"]}:{b["iso"]}:{metric}:{start}:{end}:{year}',
                       'kind': 'emissions', 'status': 'ok', 'title': f'{a["name"]} ↔ {b["name"]}',
                       'summary': f'{year}, {a["name"]} − {b["name"]}: {number(pa["value"]-pb["value"], 3, True)} {unit}. '
                       'Aynı gösterge ve yılın farkı; nedensellik veya istatistiksel anlamlılık sonucu değildir.'})
    return output
