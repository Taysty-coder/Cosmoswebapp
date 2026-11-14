"""Fetch the two protected acceptance inputs using the official NASA client.

Default: use an existing environment/netrc login without prompting or persisting.
--login: allow the user to enter credentials locally, without persisting them.
Never run --login in a chat tool: use a private local terminal.
"""
import argparse
import contextlib
import hashlib
import io
import json
import zipfile
from datetime import datetime, timezone
from pathlib import Path

import earthaccess
import httpx
import numpy as np
import xarray as xr

from .audit import public_fetch, write_json
from .config import CMR, ROOT, SOURCES


def authenticate(interactive=False):
    for strategy in ('environment', 'netrc'):
        try:
            with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
                auth = earthaccess.login(strategy=strategy, persist=False)
            if auth.authenticated:
                return True
        except Exception:
            # Do not expose the exception: authentication errors may include sensitive URLs.
            pass
    if interactive:
        return earthaccess.login(strategy='interactive', persist=False).authenticated
    return False


def find_granule(root, key, collection):
    params = {'collection_concept_id': collection, 'page_size': 100}
    if key == 'merra2':
        params['temporal'] = '2000-01-01T00:00:00Z,2000-01-31T23:59:59Z'
    url = str(httpx.URL(CMR + 'granules.json', params=params))
    raw = public_fetch(url, root / 'raw' / 'catalogs' / f'{key}-granules.json')
    entries = json.loads(raw)['feed']['entry']
    if key == 'mask':
        entries = [e for e in entries if e['title'] == 'gpw-v4-national-identifier-grid-rev11_30_sec_tif.zip']
    if len(entries) != 1:
        raise ValueError(f'{key}: expected exactly one sample granule')
    entry = entries[0]
    links = [link['href'] for link in entry['links'] if not link.get('inherited')
             and link.get('rel', '').endswith('/data#') and link['href'].startswith('https://')]
    if len(links) != 1:
        raise ValueError(f'{key}: ambiguous download link')
    return {'id': entry['id'], 'title': entry['title'], 'url': links[0]}


def validate_merra(path):
    with xr.open_dataset(path) as ds:
        if ds.attrs.get('ShortName') != 'M2TMNXSLV' or ds.attrs.get('VersionID') != '5.12.4':
            raise ValueError('MERRA-2 product/version metadata mismatch')
        if 'T2M' not in ds or ds.T2M.attrs.get('units') != 'K':
            raise ValueError('Expected MERRA-2 T2M in Kelvin')
        if set(ds.T2M.dims) != {'time', 'lat', 'lon'} or ds.sizes['time'] != 1:
            raise ValueError('Expected monthly three-dimensional T2M')
        if int(ds.time.dt.year[0]) != 2000 or int(ds.time.dt.month[0]) != 1:
            raise ValueError('Unexpected sample month')
        if not np.allclose(np.diff(ds.lat), .5) or not np.allclose(np.diff(ds.lon), .625):
            raise ValueError('Unexpected MERRA-2 grid')
        data = ds.T2M.values
        valid = np.isfinite(data)
        if not valid.any() or (data[valid] < 150).any() or (data[valid] > 350).any():
            raise ValueError('Invalid MERRA-2 temperatures')
        return {'product': 'M2TMNXSLV', 'version': '5.12.4', 'variable': 'T2M',
                'unit': 'K', 'sizes': dict(ds.sizes), 'country_mean_validated': False}


def run(root=ROOT, interactive=False):
    root = Path(root)
    audit = json.loads((root / 'acceptance.json').read_text(encoding='utf-8'))
    result = {'checked_at': datetime.now(timezone.utc).isoformat(), 'authenticated': False,
              'publication_allowed': False, 'inputs': {}, 'errors': []}
    for key in ('merra2', 'mask'):
        result['inputs'][key] = find_granule(root, key, audit['collections'][key]['id'])
    result['authenticated'] = authenticate(interactive)
    if not result['authenticated']:
        result['errors'].append('earthdata_login_required')
        write_json(root / 'earthdata-report.json', result)
        return result
    for key, item in result['inputs'].items():
        try:
            folder = root / 'raw' / key
            folder.mkdir(parents=True, exist_ok=True)
            with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
                files = earthaccess.download(item['url'], local_path=folder, threads=1, show_progress=False)
            if len(files) != 1 or not Path(files[0]).is_file():
                raise ValueError('Download did not return one file')
            path = Path(files[0])
            with path.open('rb') as stream:
                digest = hashlib.file_digest(stream, 'sha256').hexdigest()
            item.update(path=str(path), bytes=path.stat().st_size, sha256=digest)
            if key == 'merra2':
                item['validation'] = validate_merra(path)
            else:
                with zipfile.ZipFile(path) as archive:
                    # Do not extract untrusted zip paths. The next stage reads the selected TIFF via /vsizip/.
                    item['members'] = [{'name': i.filename, 'bytes': i.file_size} for i in archive.infolist()]
                    item['archive_crc_ok'] = archive.testzip() is None
                item['country_codes_verified'] = False
            write_json(path.with_suffix(path.suffix + '.meta.json'),
                       {'source': SOURCES[key], 'granule': item, 'accessed_at': result['checked_at']})
        except Exception as exc:
            result['errors'].append({'source': key, 'error_type': type(exc).__name__})
    write_json(root / 'earthdata-report.json', result)
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=ROOT)
    parser.add_argument('--login', action='store_true')
    args = parser.parse_args()
    result = run(args.root, args.login)
    print(json.dumps({'authenticated': result['authenticated'], 'errors': result['errors'],
                      'publication_allowed': False}, indent=2))
    return int(bool(result['errors']))


if __name__ == '__main__':
    raise SystemExit(main())
