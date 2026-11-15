"""Stage 2001–2018 MODIS independently; never replace live clean.sqlite.

python -u -m app.data.backfill. Progress: data/ndvi-history/status.json.
Staged data must be audited and merged before extending the live analysis period.
"""
import json
from datetime import datetime, timezone

from .sources.base import DATA_DIR, RawStore, SourceError, load_config, load_sites
from .sources.modis import ModisSource
from .store import read_rows, write_rows


def main():
    folder = DATA_DIR / 'ndvi-history'
    folder.mkdir(parents=True, exist_ok=True)
    config = load_config()['modis']
    config = {**config, 'period': {'start_year': 2001, 'end_year': 2018},
              'timeout_seconds': 45, 'max_retries': 1}
    state = {'period': config['period'], 'state': 'running', 'sites': {},
             'publication_allowed': False}

    def save():
        state['updated_at'] = datetime.now(timezone.utc).isoformat()
        temporary = folder/'status.tmp'
        temporary.write_text(json.dumps(state, indent=2), encoding='utf-8')
        temporary.replace(folder/'status.json')

    save()
    source = ModisSource(config, RawStore(folder/'raw'))
    def key(row):
        return row.site, row.year, row.month, row.variable

    all_rows = {key(row): row for row in read_rows(folder/'staged.sqlite')}
    try:
        for site in load_sites():
            state['active_site'] = site['id']
            save()
            try:
                downloaded = source.download(site, 2001, 2025)
                cleaned = source.clean(site, downloaded.payloads, 2001, 2018)
                fresh_keys = {key(row) for row in cleaned.rows}
                retained = sum(row.site == site['id'] and k not in fresh_keys for k, row in all_rows.items())
                all_rows.update({key(row): row for row in cleaned.rows})
                state['sites'][site['id']] = {'rows_rebuilt': len(cleaned.rows),
                    'retained_rows_pending_revalidation': retained, 'failed_requests': downloaded.failures}
                write_rows(folder/'staged.sqlite', list(all_rows.values()))
            except (SourceError, ValueError, KeyError, TypeError) as exc:
                state['sites'][site['id']] = {'failed_requests': [{'request': 'clean', 'error': str(exc)}]}
                # Preserve previously staged data and continue with other sites.
            save()
        state['state'] = 'partial' if any(s['failed_requests'] for s in state['sites'].values()) else 'downloaded_pending_acceptance'
    except Exception:
        state['state'] = 'failed'
        raise
    finally:
        source.client.close()
        save()


if __name__ == '__main__':
    main()
