"""python -m app.emissions.fetch; immutable source snapshots and separate database."""
import hashlib
import json
from datetime import datetime, timezone

import httpx

from app.data.sources.base import DATA_DIR
from .service import BASE_URL, COUNTRIES, parse, store


def main():
    folder = DATA_DIR / 'emissions'
    raw = folder / 'raw'
    raw.mkdir(parents=True, exist_ok=True)
    bodies, sources = {}, {}
    with httpx.Client(timeout=90, follow_redirects=True) as client:
        for name in ('owid_co2.csv', 'owid_co2.codebook.csv'):
            response = client.get(BASE_URL + name)
            response.raise_for_status()
            body = response.content
            digest = hashlib.sha256(body).hexdigest()
            path = raw / f'{digest}-{name}'
            path.write_bytes(body)
            metadata = {'url': str(response.url), 'sha256': digest, 'bytes': len(body),
                        'downloaded_at': datetime.now(timezone.utc).isoformat(),
                        'last_modified': response.headers.get('last-modified'), 'file': path.name}
            path.with_suffix('.meta.json').write_text(json.dumps(metadata, indent=2), encoding='utf-8')
            bodies[name], sources[name] = body, metadata
    rows = parse(bodies['owid_co2.csv'], bodies['owid_co2.codebook.csv'])
    report = {'sources': sources, 'countries': {}, 'definition': 'territorial_CO2_excluding_land_use_change'}
    for iso in COUNTRIES:
        valid = [r[1] for r in rows if r[0] == iso and r[2] is not None and r[3] is not None]
        report['countries'][iso] = {'first': min(valid), 'last': max(valid), 'n_years': len(valid),
                                    'missing_2001_2025': sorted(set(range(2001, 2026))-set(valid))}
    store(folder / 'emissions.sqlite', rows, json.dumps(report, ensure_ascii=False))
    (folder / 'acceptance.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps(report['countries'], indent=2))


if __name__ == '__main__':
    main()
