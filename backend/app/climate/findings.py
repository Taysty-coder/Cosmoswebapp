"""Python-authored projection summaries for Gemini and UI evidence."""
from app.chat.findings import number

from .service import SCENARIO_LABELS


def projection_findings(result: dict, scenario: str, year: int | None = None) -> list[dict]:
    if year is not None and year not in result['scenario_years']:
        raise ValueError('Yıl, hazırlanan senaryo yıllarından biri olmalı: '
                         + ', '.join(map(str, result['scenario_years'])))
    reference = f'{result["reference"]["start_year"]}–{result["reference"]["end_year"]}'
    label = SCENARIO_LABELS[scenario]
    output = []
    for country in result['countries']:
        for point in country['scenarios'][scenario]:
            if year is not None and point['year'] != year:
                continue
            summary = (f'{country["name"]} örnek kutusu ({country["box"]["label"]}; ülke ortalaması değildir), '
                       f'{label}, {point["year"]}: ')
            if point['status'] != 'ok':
                summary += (f'en az {result["min_models"]} model gerekli, {point["n_models"]} model var; '
                            'sonuç üretilmedi.')
            else:
                summary += (f'model ortancası {number(point["median"], 2, True)} °C, model aralığı '
                            f'{number(point["low"], 2, True)} … {number(point["high"], 2, True)} °C '
                            f'({point["n_models"]} model; her modelin kendi {reference} ortalamasına göre yıllık '
                            'ortalama sıcaklık farkı). Tek yıl değeri.')
            summary += ' NASA NEX-GDDP-CMIP6 v2.0 iklim modeli projeksiyonu; gözlem veya tahmin değildir.'
            output.append({'id': f'projection:{country["iso"]}:{scenario}:{point["year"]}', 'kind': 'projection',
                           'title': f'Projeksiyon · {country["name"]} · {label} · {point["year"]}',
                           'summary': summary, 'status': point['status']})
    return output
