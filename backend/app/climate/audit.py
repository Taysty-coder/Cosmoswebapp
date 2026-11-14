"""Reproducible, bounded NASA preflight. Never substitutes another product/version.

Run: python -m app.climate.audit
Only public catalogs are fetched. Credentials and authentication responses are
never written to the evidence cache. File validation is a separate acceptance step.
"""
import argparse
import hashlib
import json
import re
import shutil
import time
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

import httpx

from .config import CMR, EXPERIMENTS, MODELS, ROOT, SOURCES, THREDDS, VARIANT, years


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_suffix(path.suffix + '.tmp')
    temp.write_text(json.dumps(value, ensure_ascii=False, indent=2, allow_nan=False), encoding='utf-8')
    temp.replace(path)


def public_fetch(url, path):
    """Refresh metadata each run; preserve exact bytes with request provenance."""
    with httpx.Client(timeout=60, follow_redirects=True) as client:
        for attempt in range(3):
            response = client.get(url)
            if response.status_code not in (429, 500, 502, 503, 504) or attempt == 2:
                break
            time.sleep(2 ** attempt)
        response.raise_for_status()
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(response.content)
    write_json(path.with_suffix(path.suffix + '.meta.json'), {
        'request_url': url, 'accessed_at': datetime.now(timezone.utc).isoformat(),
        'sha256': hashlib.sha256(response.content).hexdigest(), 'bytes': len(response.content),
    })
    return response.content


def catalog_inventory(content, model, experiment):
    """Select only exact v2 filenames from the server-provided catalog."""
    root = ET.fromstring(content)
    pattern = re.compile(rf'tas_day_{re.escape(model)}_{experiment}_{VARIANT}_([^/]+)_(\d{{4}})_v2\.0\.nc$')
    entries = {}
    for node in root.iter():
        path = node.attrib.get('urlPath', '')
        match = pattern.fullmatch(path.rsplit('/', 1)[-1])
        if match:
            year = int(match[2])
            if year in entries:
                raise ValueError(f'Duplicate year/grid: {model}/{experiment}/{year}')
            entries[year] = {'year': year, 'path': path, 'grid': match[1]}
    expected = set(years(experiment))
    return {'model': model, 'experiment': experiment, 'version': '2.0',
            'expected_years': len(expected), 'missing_years': sorted(expected - entries.keys()),
            'files': [entries[y] for y in sorted(expected & entries.keys())]}


def safe_error(exc):
    # Do not dump responses, redirects, tokens, passwords or URL query parameters.
    if isinstance(exc, httpx.HTTPStatusError):
        return f'HTTP {exc.response.status_code}'
    return type(exc).__name__


def audit(root=ROOT):
    root = Path(root)
    raw = root / 'raw' / 'catalogs'
    raw.mkdir(parents=True, exist_ok=True)
    report = {'checked_at': datetime.now(timezone.utc).isoformat(), 'status': 'blocked',
              'publication_allowed': False, 'sources': SOURCES, 'collections': {},
              'inventories': [], 'errors': [], 'pending': [
                  'Authenticated MERRA-2 sample and metadata validation',
                  '30-arcsecond SEDAC mask and country-code mapping validation',
                  'NEX sample metadata and complete-calendar validation',
                  'Country weights, independent numerical and Giovanni comparison',
                  'Measured download/storage estimate',
              ], 'free_disk_bytes': shutil.disk_usage(root).free}
    for key in ('merra2', 'mask'):
        spec = SOURCES[key]
        url = str(httpx.URL(CMR + 'collections.json', params={
            'short_name': spec['short_name'], 'version': spec['version'], 'page_size': 2}))
        try:
            entries = json.loads(public_fetch(url, raw / f'{key}.json'))['feed']['entry']
            if len(entries) != 1:
                raise ValueError('Expected one exact collection')
            entry = entries[0]
            if entry['short_name'] != spec['short_name'] or entry['version_id'] != spec['version']:
                raise ValueError('Collection identity mismatch')
            report['collections'][key] = {k: entry[k] for k in ('id', 'short_name', 'version_id', 'title')}
        except (httpx.HTTPError, ValueError, KeyError) as exc:
            report['errors'].append({'source': key, 'error': safe_error(exc)})

    def check(pair):
        model, experiment = pair
        path = f'AMES/NEX/GDDP-CMIP6/{model}/{experiment}/{VARIANT}/tas/'
        try:
            content = public_fetch(THREDDS + 'catalog/' + path + 'catalog.xml',
                                   raw / f'{model}-{experiment}.xml')
            return catalog_inventory(content, model, experiment)
        except (httpx.HTTPError, ValueError, ET.ParseError) as exc:
            return {'model': model, 'experiment': experiment, 'error': safe_error(exc)}
    with ThreadPoolExecutor(max_workers=2) as pool:
        report['inventories'] = list(pool.map(check, [(m, e) for m in MODELS for e in EXPERIMENTS]))
    inventories = report['inventories']
    report['catalogs_verified'] = (not report['errors'] and all(
        'error' not in item and not item['missing_years'] for item in inventories))
    report['verified_nex_files'] = sum(len(item.get('files', [])) for item in inventories)
    write_json(root / 'acceptance.json', report)
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=ROOT)
    args = parser.parse_args()
    result = audit(args.root)
    print(json.dumps({k: result[k] for k in ('status', 'catalogs_verified', 'verified_nex_files', 'errors', 'pending')},
                     ensure_ascii=False, indent=2))
    return 0 if result['catalogs_verified'] else 1


if __name__ == '__main__':
    raise SystemExit(main())
