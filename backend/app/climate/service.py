"""Future Lab: model spread of annual temperature change, computed in Python.

Reads only climate.sqlite (standard library); NetCDF handling lives in ingest.py.
Values are climate-model projections for a small sample box inside each country.
They are not observations, forecasts or national averages.
"""
import json
import math
import sqlite3
import statistics
from contextlib import closing
from pathlib import Path

from .config import COUNTRIES, MODELS, SCENARIOS, SOURCES

CONFIG_PATH = Path(__file__).with_name('future.json')
SCENARIO_LABELS = {'ssp126': 'SSP1-2.6', 'ssp245': 'SSP2-4.5', 'ssp370': 'SSP3-7.0'}
UNIT = '°C'
BOX_NOTE = 'Ülke içi örnek alan; ülke ortalaması değildir.'


def load_config(path: Path = CONFIG_PATH) -> dict:
    return json.loads(path.read_text(encoding='utf-8'))


def store(path: Path, rows: list[tuple], provenance: str):
    """rows: (iso, model, experiment, year, tas_c, days, calendar, sha256)."""
    path.parent.mkdir(parents=True, exist_ok=True)
    with closing(sqlite3.connect(path)) as db, db:
        db.execute('CREATE TABLE IF NOT EXISTS annual (iso TEXT, model TEXT, experiment TEXT, year INTEGER, '
                   'tas_c REAL NOT NULL, days INTEGER, calendar TEXT, sha256 TEXT, '
                   'PRIMARY KEY(iso, model, experiment, year))')
        db.execute('CREATE TABLE IF NOT EXISTS metadata (id INTEGER PRIMARY KEY, provenance TEXT)')
        db.execute('DELETE FROM annual')
        db.executemany('INSERT INTO annual VALUES (?,?,?,?,?,?,?,?)', rows)
        db.execute('INSERT OR REPLACE INTO metadata VALUES (1,?)', (provenance,))


def catalog(config: dict | None = None) -> dict:
    config = config or load_config()
    return {'countries': [{'iso': iso, 'name': name, 'box': {**config['boxes'][iso], 'note': BOX_NOTE}}
                          for iso, name in COUNTRIES.items()],
            'scenarios': [{'id': s, 'label': SCENARIO_LABELS[s]} for s in SCENARIOS],
            'scenario_years': config['scenario_years'], 'reference': config['reference'],
            'models': list(MODELS), 'variable': 'tas', 'unit': UNIT}


def _point(year: int, values: dict[str, float], min_models: int) -> dict:
    """Median and min–max across models. Fewer than min_models → no number."""
    base = {'year': year, 'n_models': len(values), 'models': sorted(values)}
    if len(values) < min_models:
        return {**base, 'status': 'insufficient_data', 'median': None, 'low': None, 'high': None}
    numbers = list(values.values())
    return {**base, 'status': 'ok', 'median': statistics.median(numbers), 'low': min(numbers), 'high': max(numbers)}


def projections(path: Path, countries: list[str], scenarios: list[str], config: dict | None = None) -> dict:
    config = config or load_config()
    if not countries or len(set(countries)) != len(countries) or any(c not in COUNTRIES for c in countries):
        raise ValueError('Ülke geçersiz.')
    if not scenarios or len(set(scenarios)) != len(scenarios) or any(s not in SCENARIOS for s in scenarios):
        raise ValueError('Senaryo geçersiz.')
    if not path.is_file():
        raise FileNotFoundError('İklim projeksiyon verisi henüz hazırlanmadı.')
    start, end = config['reference']['start_year'], config['reference']['end_year']
    reference_years = range(start, end + 1)
    minimum = config['min_models']
    with closing(sqlite3.connect(f'{path.resolve().as_uri()}?mode=ro', uri=True)) as db:
        provenance = json.loads(db.execute('SELECT provenance FROM metadata WHERE id=1').fetchone()[0])
        result = []
        for iso in countries:
            series: dict[tuple[str, str], dict[int, float]] = {}
            for model, experiment, year, value in db.execute(
                    'SELECT model, experiment, year, tas_c FROM annual WHERE iso=?', (iso,)):
                series.setdefault((model, experiment), {})[year] = value
            # Her model yalnızca kendi historical çalışmasının eksiksiz referans ortalamasıyla kıyaslanır.
            reference = {}
            for model in MODELS:
                historical = series.get((model, 'historical'), {})
                if all(year in historical for year in reference_years):
                    reference[model] = math.fsum(historical[year] for year in reference_years) / len(reference_years)

            def points(experiment: str, years) -> list[dict]:
                return [_point(year, {model: series[(model, experiment)][year] - reference[model]
                                      for model in reference if year in series.get((model, experiment), {})}, minimum)
                        for year in years]
            by_scenario = {s: points(s, config['scenario_years']) for s in scenarios}
            ok = any(p['status'] == 'ok' for values in by_scenario.values() for p in values)
            result.append({'iso': iso, 'name': COUNTRIES[iso], 'box': {**config['boxes'][iso], 'note': BOX_NOTE},
                           'status': 'ok' if ok else 'insufficient_data',
                           'reference_models': [{'model': m, 'mean_c': v} for m, v in reference.items()],
                           'excluded_models': [m for m in MODELS if m not in reference],
                           'historical': points('historical', reference_years), 'scenarios': by_scenario})
    return {'variable': 'tas', 'unit': UNIT, 'reference': config['reference'], 'min_models': minimum,
            'models': list(MODELS), 'scenario_years': config['scenario_years'],
            'scenario_labels': {s: SCENARIO_LABELS[s] for s in scenarios},
            'countries': result, 'provenance': provenance,
            'source': {'title': 'NASA NEX-GDDP-CMIP6 v2.0 (tas)', 'url': SOURCES['nex']['url']},
            'method': (f'Her model için kutu ortalaması yıllık sıcaklık (K−273,15 = °C), aynı modelin historical '
                       f'çalışmasının {start}–{end} ortalamasından çıkarılır. Ortanca ve en düşük–en yüksek değer '
                       f'modeller arasındadır. En az {minimum} model yoksa sonuç üretilmez.'),
            'notes': ['İklim modeli projeksiyonudur; gözlem, tahmin veya kesinlik bildirimi değildir.',
                      'Değerler ülke içindeki küçük bir örnek kutuya aittir; ülke ortalaması değildir.',
                      'Senaryo yılları tek yıl değerleridir; yıllar arası doğal değişkenlik içerir, çok yıllık ortalama değildir.',
                      'Model aralığı beş modelin en düşük ve en yüksek değeridir; olasılık aralığı değildir.',
                      'Eksik yıl veya model doldurulmaz. CO₂ panelindeki ülke emisyonlarıyla nedensel bağ kurulmaz.',
                      'NEX-GDDP-CMIP6, farklı kurumların CMIP6 modellerinin NASA tarafından ölçek küçültülmüş ürünüdür.']}
