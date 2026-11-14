"""Temiz tablodan alan analizlerini üretir. HTTP uç noktaları ve ASTRA araçları aynı yolu kullanır."""
from pathlib import Path

from ..data.quality import variable_info
from ..data.sources.base import load_config, load_sites
from ..data.store import DB_NAME, read_rows
from .service import analyze_site, load_analysis_config


class AnalysisUnavailable(Exception):
    def __init__(self, status: int, code: str, message: str):
        super().__init__(message)
        self.status, self.code, self.message = status, code, message


def analyze_sites(data_dir: Path, site_ids: list[str]) -> list[dict]:
    """Verilen alanların analizleri. Bilinmeyen alan ya da indirilmemiş veri hata olarak yükselir."""
    sites = {site['id']: site for site in load_sites()}
    if any(site_id not in sites for site_id in site_ids):
        raise AnalysisUnavailable(404, 'unknown_site', 'Bilinmeyen çalışma alanı. Geçerli kimlikler için /api/sites.')
    path = data_dir / DB_NAME
    if not path.is_file():
        raise AnalysisUnavailable(503, 'data_unavailable', 'Veri henüz indirilmedi. Backend klasöründe '
                                                           '`python -m app.data.fetch` komutunu çalıştırın.')
    config, info = load_analysis_config(), variable_info(load_config())
    return [analyze_site(sites[site_id], {variable: read_rows(path, site_id, variable)
                                          for variable in config['variables']}, config, info)
            for site_id in site_ids]
