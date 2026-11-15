"""Future Lab ingestion: annual box means from real NEX-GDDP-CMIP6 v2.0 files.

Run after audit: python -m app.climate.ingest [--compute-only] [--workers N]
Each box is a fixed sample area inside a country, NOT a national average.
Raw NetCDF subsets are kept unchanged with URL, time and SHA256. Missing or
invalid files are reported and never filled.
"""
import argparse
import json
import shutil
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

import httpx
import numpy as np
import xarray as xr

from .audit import safe_error, write_json
from .config import ROOT, SOURCES, THREDDS
from .samples import download
from .service import load_config, store
from .validate import validate_nex


def annual_mean_c(ds) -> float:
    """cos(enlem) ağırlıklı kutu ortalaması, dosyanın kendi takvimindeki tüm günler; K → °C."""
    weights = np.cos(np.deg2rad(ds.lat))
    return float(ds.tas.weighted(weights).mean(('lat', 'lon')).mean('time')) - 273.15


def plan(acceptance: dict, config: dict) -> list[dict]:
    reference = range(config['reference']['start_year'], config['reference']['end_year'] + 1)
    jobs = []
    for item in acceptance['inventories']:
        wanted = reference if item['experiment'] == 'historical' else config['scenario_years']
        files = {f['year']: f for f in item['files']}
        for year in wanted:
            for iso, box in config['boxes'].items():
                job = {'iso': iso, 'model': item['model'], 'experiment': item['experiment'], 'year': year}
                if year not in files:
                    jobs.append({**job, 'error': 'not_in_catalog'})
                    continue
                url = str(httpx.URL(THREDDS + 'ncss/grid/' + files[year]['path'], params={
                    'var': 'tas', 'north': box['north'], 'south': box['south'], 'west': box['west'],
                    'east': box['east'], 'time_start': f'{year}-01-01T00:00:00Z',
                    'time_end': f'{year}-12-31T23:59:59Z', 'accept': 'netcdf4', 'addLatLon': 'true'}))
                jobs.append({**job, 'url': url})
    return jobs


def run(root=ROOT, compute_only=False, workers=4):
    root = Path(root)
    config = load_config()
    acceptance = json.loads((root / 'acceptance.json').read_text(encoding='utf-8'))
    if not acceptance['catalogs_verified']:
        raise ValueError('Catalog audit must pass before ingestion')
    jobs = plan(acceptance, config)
    raw = root / 'raw' / 'future'

    def fetch(job):
        if 'error' in job:
            return job
        name = f"{job['model']}-{job['experiment']}-{job['iso']}-{job['year']}.nc"
        path = raw / name
        job = {**job, 'path': path}
        # Kabul aşamasında aynı adresle indirilmiş kesit varsa yeniden indirilmez.
        sample = root / 'raw' / 'samples' / f"{job['model']}-{job['experiment']}-{job['iso']}.nc"
        sample_meta = sample.with_suffix('.meta.json')
        if not path.is_file() and sample.is_file() and sample_meta.is_file():
            if json.loads(sample_meta.read_text(encoding='utf-8')).get('request_url') == job['url']:
                raw.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(sample, path)
                shutil.copyfile(sample_meta, path.with_suffix('.meta.json'))
        if compute_only and not (path.is_file() and path.with_suffix('.meta.json').is_file()):
            return {**job, 'error': 'not_downloaded'}
        try:
            return {**job, 'evidence': download(job['url'], path)}
        except (httpx.HTTPError, ValueError, OSError) as exc:
            return {**job, 'error': safe_error(exc)}

    done = 0

    def tracked(job):
        nonlocal done
        result = fetch(job)
        done += 1
        if done % 50 == 0:
            print(f'{done}/{len(jobs)}', flush=True)
        return result
    with ThreadPoolExecutor(max_workers=workers) as pool:
        results = list(pool.map(tracked, jobs))
    # netCDF4/HDF5 are not thread-safe: validation and means run in the main thread.
    rows, errors, extents, calendars, licenses = [], [], {}, set(), set()
    for job in results:
        key = {k: job[k] for k in ('iso', 'model', 'experiment', 'year')}
        if 'error' in job:
            errors.append({**key, 'error': job['error']})
            continue
        try:
            with xr.open_dataset(job['path']) as ds:
                check = validate_nex(ds, job['model'], job['experiment'], job['year'])
                if check['valid_fraction'] != 1.0:
                    raise ValueError('Missing cells in box')
                value = annual_mean_c(ds)
        except (ValueError, OSError, KeyError) as exc:
            errors.append({**key, 'error': str(exc) if isinstance(exc, ValueError) else type(exc).__name__})
            continue
        extents.setdefault(job['iso'], set()).add((*check['lat_extent'], *check['lon_extent'], check['shape']['lat'], check['shape']['lon']))
        calendars.add(check['calendar'])
        licenses.add(check['license'])
        rows.append((job['iso'], job['model'], job['experiment'], job['year'], value,
                     check['days'], check['calendar'], job['evidence']['sha256']))
    provenance = {
        'source': SOURCES['nex'], 'access': 'NCCS THREDDS NetCDF Subset Service', 'variable': 'tas',
        'built_at': datetime.now(timezone.utc).isoformat(), 'files': len(rows), 'expected_files': len(jobs),
        'missing_files': len(errors), 'calendars': sorted(calendars), 'licenses': sorted(licenses),
        'actual_grid': {iso: [{'lat_min': e[0], 'lat_max': e[1], 'lon_min': e[2], 'lon_max': e[3],
                               'n_lat': e[4], 'n_lon': e[5]} for e in sorted(values)]
                        for iso, values in extents.items()},
        'weighting': 'cos(latitude)', 'country_mean_validated': False,
    }
    store(root / 'climate.sqlite', rows, json.dumps(provenance, ensure_ascii=False))
    report = {'checked_at': provenance['built_at'], 'expected_files': len(jobs), 'stored_rows': len(rows),
              'errors': errors, 'provenance': provenance}
    write_json(root / 'future-report.json', report)
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=ROOT)
    parser.add_argument('--compute-only', action='store_true', help='Use only files already downloaded')
    parser.add_argument('--workers', type=int, default=4)
    args = parser.parse_args()
    result = run(args.root, args.compute_only, args.workers)
    print(json.dumps({'expected_files': result['expected_files'], 'stored_rows': result['stored_rows'],
                      'errors': len(result['errors']), 'first_errors': result['errors'][:5]}, ensure_ascii=False, indent=2))
    return int(bool(result['errors']))


if __name__ == '__main__':
    raise SystemExit(main())
