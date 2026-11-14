"""Veri indirme komutu: `python -m app.data.fetch` (backend klasöründen).

Önbellekte olan istek yeniden yapılmaz. Temiz tablo ve kalite raporu her çalıştırmada
ham önbellekten baştan üretilir. `--offline` ağa çıkmadan yalnızca önbelleği işler.
"""
import argparse
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from .quality import build_report, render_markdown
from .sources.base import DATA_DIR, RawStore, Source, load_config, load_sites
from .sources.modis import ModisSource
from .sources.power import PowerSource
from .store import DB_NAME, dedupe, write_rows

REPORT_JSON = 'quality_report.json'
REPORT_MD = 'quality_report.md'


def run(sources: list[Source], sites: list[dict], config: dict, data_dir: Path,
        start_year: int, end_year: int, log=print) -> dict:
    rows, failures, duplicates, modis_details = [], [], {}, {}

    def work(source: Source, site: dict):
        downloaded = source.download(site, start_year, end_year)
        cleaned = source.clean(site, downloaded.payloads, start_year, end_year)
        return source, site, downloaded, cleaned

    jobs = [(source, site) for source in sources for site in sites]
    with ThreadPoolExecutor(max_workers=max(1, len(jobs))) as pool:  # asıl sınır adaptörün semaforunda
        futures = [(source, site, pool.submit(work, source, site)) for source, site in jobs]
    for source, site, future in futures:
        try:
            _, _, downloaded, cleaned = future.result()
        except Exception as exc:  # bir kaynağın hatası diğerini durdurmaz
            failures.append({'source': source.name, 'site': site['id'], 'request': '-', 'error': str(exc)})
            log(f'[{source.name}] {site["id"]}: HATA {exc}')
            continue
        rows += cleaned.rows
        failures += downloaded.failures
        duplicates[source.name] = duplicates.get(source.name, 0) + cleaned.duplicates
        if source.name == 'modis':
            modis_details[site['id']] = cleaned.details
        log(f'[{source.name}] {site["id"]}: {len(cleaned.rows)} satır, {len(downloaded.failures)} başarısız istek')

    unique, repeated = dedupe(rows)
    duplicates['table'] = len(repeated)
    write_rows(data_dir / DB_NAME, unique)
    report = build_report(unique, sites, config, start_year, end_year, duplicates, failures, modis_details)
    (data_dir / REPORT_JSON).write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    (data_dir / REPORT_MD).write_text(render_markdown(report), encoding='utf-8')
    return report


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description='NASA POWER ve MODIS verisini indirir, temizler, raporlar.')
    parser.add_argument('--offline', action='store_true', help='Ağa çıkma; yalnızca önbellekteki ham yanıtları işle.')
    args = parser.parse_args(argv)
    config = load_config()
    store = RawStore(DATA_DIR / 'raw')
    sources = [PowerSource(config['power'], store, offline=args.offline),
               ModisSource(config['modis'], store, offline=args.offline)]
    period = config['period']
    report = run(sources, load_sites(), config, DATA_DIR, period['start_year'], period['end_year'])
    common = report['common_period']
    print(f"Ortak dönem: {common.get('start')} – {common.get('end')}")
    print(f"Başarısız istek: {len(report['failed_requests'])}. Rapor: {DATA_DIR / REPORT_MD}")
    return 1 if report['failed_requests'] else 0


if __name__ == '__main__':
    sys.exit(main())
