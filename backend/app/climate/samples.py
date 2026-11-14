"""Download small real annual samples. These are NOT national averages.

Run after audit: python -m app.climate.samples
No bulk ingestion or publication is enabled by a successful sample check.
"""
import argparse
import hashlib
import json
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

import httpx
import xarray as xr

from .audit import safe_error, write_json
from .config import ROOT, THREDDS
from .validate import validate_nex

# Deliberately small, inland probes. Do not use these boxes as country masks.
PROBES = {'TUR': (32, 39, 33, 40), 'CHN': (115, 39, 116, 40),
          'EGY': (30, 26, 31, 27), 'USA': (-100, 39, -99, 40)}


def download(url, path):
    """Bounded download, exact raw bytes, integrity-checked restart cache."""
    meta = path.with_suffix('.meta.json')
    if path.is_file() and meta.is_file():
        evidence = json.loads(meta.read_text(encoding='utf-8'))
        if evidence['request_url'] == url and evidence['sha256'] == hashlib.sha256(path.read_bytes()).hexdigest():
            return evidence
    path.parent.mkdir(parents=True, exist_ok=True)
    started = time.monotonic()
    with httpx.Client(timeout=120, follow_redirects=True) as client:
        for attempt in range(3):
            response = client.get(url)
            if response.status_code not in (429, 500, 502, 503, 504) or attempt == 2:
                break
            time.sleep(2 ** attempt)
        response.raise_for_status()
    if not (response.content.startswith(b'\x89HDF') or response.content.startswith(b'CDF')):
        raise ValueError('Response is not NetCDF')
    temp = path.with_suffix('.part')
    temp.write_bytes(response.content)
    temp.replace(path)
    evidence = {'request_url': url, 'sha256': hashlib.sha256(response.content).hexdigest(),
                'bytes': len(response.content), 'seconds': time.monotonic() - started,
                'accessed_at': datetime.now(timezone.utc).isoformat()}
    write_json(meta, evidence)
    return evidence


def run(root=ROOT):
    root = Path(root)
    acceptance = json.loads((root / 'acceptance.json').read_text(encoding='utf-8'))
    if not acceptance['catalogs_verified']:
        raise ValueError('Catalog audit must pass before sample downloads')
    jobs = []
    for item in acceptance['inventories']:
        year = 2000 if item['experiment'] == 'historical' else 2050
        file = next(f for f in item['files'] if f['year'] == year)
        for country, box in PROBES.items():
            jobs.append((item, file, country, box))

    def check(job):
        item, file, country, (west, south, east, north) = job
        label = f"{item['model']}-{item['experiment']}-{country}"
        year = file['year']
        url = str(httpx.URL(THREDDS + 'ncss/grid/' + file['path'], params={
            'var': 'tas', 'north': north, 'south': south, 'west': west, 'east': east,
            'time_start': f'{year}-01-01T00:00:00Z', 'time_end': f'{year}-12-31T23:59:59Z',
            'accept': 'netcdf4', 'addLatLon': 'true'}))
        path = root / 'raw' / 'samples' / f'{label}.nc'
        try:
            evidence = download(url, path)
            # netCDF4/HDF5 are not thread-safe. Validation happens in the main thread.
            return {'probe_country': country, 'path': str(path), 'evidence': evidence,
                    'model': item['model'], 'experiment': item['experiment'], 'year': year}
        except (httpx.HTTPError, ValueError, OSError) as exc:
            return {'probe_country': country, 'model': item['model'], 'experiment': item['experiment'],
                    'error': safe_error(exc)}
    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(check, jobs))
    for result in results:
        if 'error' in result:
            continue
        try:
            with xr.open_dataset(result['path']) as ds:
                result['validation'] = validate_nex(ds, result['model'], result['experiment'], result['year'])
        except (ValueError, OSError, KeyError) as exc:
            result['error'] = str(exc) if isinstance(exc, ValueError) else type(exc).__name__
    report = {'checked_at': datetime.now(timezone.utc).isoformat(), 'expected_samples': len(jobs),
              'passed_samples': sum('error' not in r for r in results), 'samples': results,
              'country_averages_ready': False, 'publication_allowed': False}
    write_json(root / 'sample-report.json', report)
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=ROOT)
    result = run(parser.parse_args().root)
    print(json.dumps({'expected_samples': result['expected_samples'], 'passed_samples': result['passed_samples'],
                      'errors': [r for r in result['samples'] if 'error' in r]}, indent=2))
    return int(result['passed_samples'] != result['expected_samples'])


if __name__ == '__main__':
    raise SystemExit(main())
