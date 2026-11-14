"""Faz 4 uç noktaları: tek alan analizi ve iki alan karşılaştırması."""
from fastapi import APIRouter, Request
from pydantic import BaseModel, ConfigDict, Field

from ..data.quality import variable_info
from ..data.router import _data_dir, _error
from ..data.sources.base import load_config, load_sites
from ..data.store import DB_NAME, read_rows
from .service import analyze_site, compare_sites, load_analysis_config

router = APIRouter(prefix='/api')
SITE_PATTERN = r'^[a-z0-9][a-z0-9-]*$'


class AnalysisRequest(BaseModel):
    model_config = ConfigDict(extra='forbid', strict=True)
    site: str = Field(min_length=1, max_length=64, pattern=SITE_PATTERN)


class ComparisonRequest(BaseModel):
    model_config = ConfigDict(extra='forbid', strict=True)
    site_a: str = Field(min_length=1, max_length=64, pattern=SITE_PATTERN)
    site_b: str = Field(min_length=1, max_length=64, pattern=SITE_PATTERN)


def _analyze(request: Request, site_ids: list[str]):
    """Geçerli alanlar için analiz listesi ya da hata yanıtı döndürür."""
    sites = {site['id']: site for site in load_sites()}
    unknown = [site_id for site_id in site_ids if site_id not in sites]
    if unknown:
        return None, _error(404, 'unknown_site', 'Bilinmeyen çalışma alanı. Geçerli kimlikler için /api/sites.')
    path = _data_dir(request) / DB_NAME
    if not path.is_file():
        return None, _error(503, 'data_unavailable', 'Veri henüz indirilmedi. Backend klasöründe '
                                                     '`python -m app.data.fetch` komutunu çalıştırın.')
    config, info = load_analysis_config(), variable_info(load_config())
    results = [analyze_site(sites[site_id], {variable: read_rows(path, site_id, variable)
                                             for variable in config['variables']}, config, info)
               for site_id in site_ids]
    return results, None


@router.post('/analyses')
def analyses(body: AnalysisRequest, request: Request):
    results, error = _analyze(request, [body.site])
    return error or results[0]


@router.post('/comparisons')
def comparisons(body: ComparisonRequest, request: Request):
    results, error = _analyze(request, [body.site_a, body.site_b])
    return error or compare_sites(results[0], results[1])
