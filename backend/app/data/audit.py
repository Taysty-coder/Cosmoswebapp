"""Read-only historical acceptance audit: python -m app.data.audit.

Rebuilds rows in memory from validated raw responses; never replaces clean.sqlite.
The report is evidence of coverage, not approval of statistical inference.
"""
import json
from dataclasses import asdict
from datetime import datetime, timezone
from itertools import combinations
from pathlib import Path

from .quality import build_report
from .sources.base import DATA_DIR, RawStore, SourceError, load_config, load_sites
from .sources.modis import ModisSource, parse_modis_date
from .sources.power import PowerSource
from .store import DB_NAME, dedupe, read_rows


def reconcile(expected, stored):
    def keyed(rows):
        return {(r.site, r.year, r.month, r.variable): asdict(r) for r in rows}
    left, right = keyed(expected), keyed(stored)
    return {'raw_only': [list(k) for k in sorted(left.keys() - right.keys())],
            'table_only': [list(k) for k in sorted(right.keys() - left.keys())],
            'different': [list(k) for k in sorted(left.keys() & right.keys()) if left[k] != right[k]]}


def audit(data_dir: Path = DATA_DIR) -> dict:
    config, sites = load_config(), load_sites()
    period = config['period']
    start, end = period['start_year'], period['end_year']
    store = RawStore(data_dir / 'raw')
    rebuilt, failures, details, composite_coverage = [], [], {}, []
    for cls in (PowerSource, ModisSource):
        source = cls(config[cls.name], store, offline=True)
        try:
            for site in sites:
                downloaded = source.download(site, start, end)
                failures.extend(downloaded.failures)
                if cls.name == 'modis' and downloaded.payloads:
                    listing = source.fetch(source.dates_request(site))
                    p = config['modis']['period']
                    expected = {d['modis_date'] for d in listing['dates']
                                if p['start_year'] <= parse_modis_date(d['modis_date']).year <= p['end_year']}
                    received = {item['modis_date'] for payload in downloaded.payloads
                                for item in payload['subset'] if item['band'] == config['modis']['bands']['NDVI']}
                    composite_coverage.append({'site': site['id'], 'expected_composites': len(expected),
                                               'received_composites': len(expected & received),
                                               'missing_dates': sorted(expected - received)})
                try:
                    cleaned = source.clean(site, downloaded.payloads, start, end)
                    rebuilt.extend(cleaned.rows)
                    if cls.name == 'modis':
                        details[site['id']] = cleaned.details
                except (ValueError, KeyError, TypeError, SourceError) as exc:
                    failures.append({'source': cls.name, 'site': site['id'],
                                     'request': 'clean', 'error': str(exc)})
        finally:
            source.client.close()
    unique, duplicates = dedupe(rebuilt)
    stored = read_rows(data_dir / DB_NAME)
    quality = build_report(unique, sites, config, start, end,
                           {'table': len(duplicates)}, failures, details)
    comparison = reconcile(unique, stored)
    pairs = []
    for site in sites:
        valid = {v: {(r.year, r.month) for r in unique if r.site == site['id']
                     and r.variable == v and r.value is not None and r.flag == 'ok'}
                 for v in ('T2M', 'PRECTOTCORR', 'NDVI')}
        for a, b in combinations(valid, 2):
            common = sorted(valid[a] & valid[b])
            pairs.append({'site': site['id'], 'variables': [a, b], 'n_months': len(common),
                          'months': [f'{y:04d}-{m:02d}' for y, m in common],
                          'spatial_support': 'same_POWER_grid' if b == 'PRECTOTCORR'
                          else 'different_POWER_grid_and_MODIS_window',
                          'relationship_inference_validated': False})
    return {'generated_at': datetime.now(timezone.utc).isoformat(),
            'database_modified': False, 'country_mean_validated': False,
            'statistical_inference_validated': False,
            'reconstruction_matches_table': not duplicates and not any(comparison.values()),
            'reconciliation': comparison, 'quality': quality, 'pairwise_coverage': pairs,
            'ndvi_composite_coverage': composite_coverage,
            'limitations': ['NDVI 2019–2025 does not meet the 15-year trend requirement.',
                           'Monthly availability does not prove complete 16-day composite coverage.',
                           'Existing Mann–Kendall p-values lack temporal dependence correction.',
                           'NEX samples are excluded; no country series are validated.']}


def main():
    report = audit()
    output = DATA_DIR / 'historical-audit.json'
    output.write_text(json.dumps(report, ensure_ascii=False, indent=2, allow_nan=False), encoding='utf-8')
    print(json.dumps({'report': str(output), 'reconstruction_matches_table': report['reconstruction_matches_table'],
                      'failed_requests': len(report['quality']['failed_requests']),
                      'coverage': [{k: c[k] for k in ('site', 'variable', 'valid_months', 'expected_months')}
                                   for c in report['quality']['coverage'] if c['variable'] != 'EVI']}, indent=2))
    return 0 if report['reconstruction_matches_table'] and not report['quality']['failed_requests'] else 1


if __name__ == '__main__':
    raise SystemExit(main())
