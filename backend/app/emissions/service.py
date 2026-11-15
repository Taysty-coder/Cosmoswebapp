"""Validated annual CO2 records and descriptive changes, computed in Python."""
import csv
import io
import math
import sqlite3
from contextlib import closing
from pathlib import Path

COUNTRIES = {'TUR': 'Türkiye', 'CHN': 'Çin', 'EGY': 'Mısır', 'USA': 'ABD'}
BASE_URL = 'https://catalog.ourworldindata.org/emissions/owid_co2/'
UNITS = {'co2': 'million tonnes (Mt)', 'co2_per_capita': 'tonnes per person (t/person)'}
DEFINITION = 'Ülkesel CO₂; fosil yakıt ve sanayi, arazi kullanım değişimi hariç. Tüketim temelli veya toplam sera gazı emisyonu değildir.'


def parse(data: bytes, codebook: bytes) -> list[tuple]:
    book = {r['column']: r for r in csv.DictReader(io.StringIO(codebook.decode('utf-8-sig')))}
    for key, unit in UNITS.items():
        if book.get(key, {}).get('unit') != unit:
            raise ValueError(f'OWID birimi doğrulanamadı: {key}')
    if ('excluding land-use change' not in book['co2'].get('description', '')
            or 'not land-use change' not in book['co2_per_capita'].get('description', '')):
        raise ValueError('CO₂ kapsam tanımı değişmiş; veri kabulü durduruldu.')
    reader = csv.DictReader(io.StringIO(data.decode('utf-8-sig')))
    if not {'iso_code', 'country', 'year', *UNITS} <= set(reader.fieldnames or []):
        raise ValueError('OWID sütunları eksik.')
    rows, seen = [], set()
    for r in reader:
        if r['iso_code'] not in COUNTRIES:
            continue
        year = int(r['year'])
        if not 1750 <= year <= 2100:
            raise ValueError('Geçersiz yıl.')
        key = r['iso_code'], year
        if key in seen:
            raise ValueError('Tekrarlanan ülke/yıl.')
        seen.add(key)
        values = []
        for field in UNITS:
            value = float(r[field]) if r[field].strip() else None
            if value is not None and (not math.isfinite(value) or value < 0):
                raise ValueError(f'Geçersiz {field} değeri.')
            values.append(value)
        rows.append((*key, *values))
    for iso in COUNTRIES:
        if not any(r[0] == iso and r[2] is not None and r[3] is not None for r in rows):
            raise ValueError(f'Ülke verisi yok: {iso}')
    return sorted(rows)


def store(path: Path, rows: list[tuple], provenance: str):
    path.parent.mkdir(parents=True, exist_ok=True)
    with closing(sqlite3.connect(path)) as db, db:
        db.execute('CREATE TABLE IF NOT EXISTS annual (iso TEXT, year INTEGER, co2 REAL, co2_per_capita REAL, PRIMARY KEY(iso,year))')
        db.execute('CREATE TABLE IF NOT EXISTS metadata (id INTEGER PRIMARY KEY, provenance TEXT)')
        db.execute('DELETE FROM annual')
        db.executemany('INSERT INTO annual VALUES (?,?,?,?)', rows)
        db.execute('INSERT OR REPLACE INTO metadata VALUES (1,?)', (provenance,))


def percent_change(first, last):
    return None if first is None or last is None or first == 0 else (last - first) / first * 100


REDUCTION_PERCENTS = (10, 20, 30)  # önceden sabit; sonuca göre değiştirilmez


def reductions(path: Path, countries: list[str], year: int, metric: str = 'co2') -> dict:
    """Seçilen yılın kayıtlı değerine uygulanan aritmetik azaltım. Tahmin veya hedef değildir."""
    import json
    if metric not in UNITS or not countries or len(set(countries)) != len(countries) or any(c not in COUNTRIES for c in countries):
        raise ValueError('Ülke veya gösterge geçersiz.')
    if not 1750 <= year <= 2100:
        raise ValueError('Yıl geçersiz.')
    if not path.is_file():
        raise FileNotFoundError('CO₂ verisi henüz hazırlanmadı.')
    with closing(sqlite3.connect(f'{path.resolve().as_uri()}?mode=ro', uri=True)) as db:
        provenance = json.loads(db.execute('SELECT provenance FROM metadata WHERE id=1').fetchone()[0])
        result = []
        for iso in countries:
            # metric is restricted to the two literal column names above.
            row = db.execute(f'SELECT {metric} FROM annual WHERE iso=? AND year=?', (iso, year)).fetchone()
            value = row[0] if row else None
            result.append({'iso': iso, 'name': COUNTRIES[iso], 'value': value,
                           'status': 'ok' if value is not None else 'insufficient_data',
                           'scenarios': [] if value is None else [
                               {'percent': p, 'reduced': value * p / 100, 'remaining': value * (100 - p) / 100}
                               for p in REDUCTION_PERCENTS]})
    return {'metric': metric, 'unit': UNITS[metric], 'definition': DEFINITION, 'year': year,
            'percents': list(REDUCTION_PERCENTS), 'countries': result, 'provenance': provenance,
            'method': 'Azaltılan: E×p/100; kalan: E×(100−p)/100. E seçilen yılın kayıtlı değeridir.',
            'notes': ['Matematiksel senaryo; tahmin, hedef, taahhüt veya politika değerlendirmesi değildir.',
                      'Sıcaklık veya iklim etkisi hesaplanmaz.',
                      'Kişi başına göstergede aynı oran kişi başına değere uygulanır; nüfus değişimi modellenmez.',
                      'Veri olmayan yıl için senaryo üretilmez.']}


def analyze(path: Path, countries: list[str], start: int, end: int, metric: str = 'co2') -> dict:
    import json
    if metric not in UNITS or not countries or len(set(countries)) != len(countries) or any(c not in COUNTRIES for c in countries):
        raise ValueError('Ülke veya gösterge geçersiz.')
    if not 1750 <= start < end <= 2100:
        raise ValueError('Başlangıç yılı bitiş yılından küçük olmalı.')
    if not path.is_file():
        raise FileNotFoundError('CO₂ verisi henüz hazırlanmadı.')
    with closing(sqlite3.connect(f'{path.resolve().as_uri()}?mode=ro', uri=True)) as db:
        provenance = json.loads(db.execute('SELECT provenance FROM metadata WHERE id=1').fetchone()[0])
        result = []
        for iso in countries:
            # metric is restricted to the two literal column names above.
            values = dict(db.execute(f'SELECT year, {metric} FROM annual WHERE iso=? AND year BETWEEN ? AND ?', (iso, start-1, end)))
            points = []
            for year in range(start, end + 1):
                value, previous = values.get(year), values.get(year-1)
                points.append({'year': year, 'value': value,
                               'annual_change': None if value is None or previous is None else value-previous,
                               'annual_change_pct': percent_change(previous, value)})
            complete = all(p['value'] is not None for p in points)
            change = percent_change(values.get(start), values.get(end)) if complete else None
            result.append({'iso': iso, 'name': COUNTRIES[iso], 'points': points,
                           'n_years': sum(p['value'] is not None for p in points),
                           'missing_years': [p['year'] for p in points if p['value'] is None],
                           'status': 'ok' if complete else 'insufficient_data',
                           'period_change_pct': change,
                           'period_change_reason': 'missing_years' if not complete else 'zero_baseline' if values.get(start) == 0 else None})
    common = [year for year in range(start, end+1) if all(c['points'][year-start]['value'] is not None for c in result)]
    return {'metric': metric, 'unit': UNITS[metric], 'definition': DEFINITION,
            'period': {'start_year': start, 'end_year': end}, 'countries': result,
            'common_years': common, 'provenance': provenance,
            'method': 'Yıllık fark: E(t)−E(t−1); yüzde: 100×(son−ilk)/ilk. Eksikler doldurulmaz; sıfır başlangıçta yüzde hesaplanmaz.',
            'notes': ['Betimleyici değişim; istatistiksel anlamlılık testi değildir.',
                      'Ülke CO₂ değişimi yerel sıcaklık değişiminin doğrudan nedeni olarak yorumlanamaz.',
                      'Uluslararası havacılık ve denizcilik ülke toplamlarına dahil değildir.']}
