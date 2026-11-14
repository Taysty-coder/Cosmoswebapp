"""Temiz aylık tablo: tek SQLite tablosu. Eksik değer NULL olarak saklanır."""
import sqlite3
from contextlib import closing
from pathlib import Path

from .sources.base import Row

DB_NAME = 'clean.sqlite'
COLUMNS = ('site', 'year', 'month', 'variable', 'value', 'unit', 'source', 'quality', 'flag')
SCHEMA = '''CREATE TABLE IF NOT EXISTS monthly (
    site TEXT NOT NULL, year INTEGER NOT NULL, month INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
    variable TEXT NOT NULL, value REAL, unit TEXT NOT NULL, source TEXT NOT NULL,
    quality REAL, flag TEXT NOT NULL,
    PRIMARY KEY (site, year, month, variable))'''


def dedupe(rows: list[Row]) -> tuple[list[Row], list[Row]]:
    """Aynı (alan, yıl, ay, değişken) için ilk kaydı tutar; fazlalıkları ayrıca döndürür."""
    seen: dict[tuple, Row] = {}
    duplicates = []
    for row in rows:
        key = (row.site, row.year, row.month, row.variable)
        if key in seen:
            duplicates.append(row)
        else:
            seen[key] = row
    return list(seen.values()), duplicates


def write_rows(path: Path, rows: list[Row]) -> None:
    """Tabloyu baştan kurar; indirme komutu her çalıştığında ham önbellekten yeniden üretilir."""
    path.parent.mkdir(parents=True, exist_ok=True)
    with closing(sqlite3.connect(path)) as db, db:
        db.execute('DROP TABLE IF EXISTS monthly')
        db.execute(SCHEMA)
        db.executemany('INSERT INTO monthly VALUES (?,?,?,?,?,?,?,?,?)',
                       [tuple(getattr(row, column) for column in COLUMNS) for row in rows])


def read_rows(path: Path, site: str | None = None, variable: str | None = None) -> list[Row]:
    if not path.is_file():
        return []
    query, args = 'SELECT * FROM monthly WHERE 1=1', []
    if site is not None:
        query, args = query + ' AND site = ?', args + [site]
    if variable is not None:
        query, args = query + ' AND variable = ?', args + [variable]
    with closing(sqlite3.connect(path)) as db:
        return [Row(*record) for record in db.execute(query + ' ORDER BY site, variable, year, month', args)]
