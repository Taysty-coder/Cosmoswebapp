"""Faz 4 uç noktaları: tek alan analizi, iki alan karşılaştırması ve bulgular."""
from fastapi import APIRouter, Request
from pydantic import BaseModel, ConfigDict, Field

from ..chat.findings import feature_finding
from ..data.router import _data_dir, _error
from ..data.sources.base import load_sites
from .runner import AnalysisUnavailable, analyze_sites
from .service import compare_sites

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
    try:
        return analyze_sites(_data_dir(request), site_ids), None
    except AnalysisUnavailable as exc:
        return None, _error(exc.status, exc.code, exc.message)


@router.post('/analyses')
def analyses(body: AnalysisRequest, request: Request):
    results, error = _analyze(request, [body.site])
    return error or results[0]


@router.post('/comparisons')
def comparisons(body: ComparisonRequest, request: Request):
    results, error = _analyze(request, [body.site_a, body.site_b])
    return error or compare_sites(results[0], results[1])


@router.get('/findings')
def findings(request: Request):
    """Tüm çalışma alanlarının hesaplanmış, doğrulanmış bilimsel bulgularını döner."""
    sites = load_sites()
    ids = [s['id'] for s in sites]
    results, error = _analyze(request, ids)
    if error:
        return error
    items = []
    for r in results:
        for f in r.get('fingerprint', {}).get('features', []):
            items.append(feature_finding(r['site'], f))
    return {
        'total': len(items),
        'significant_count': sum(1 for f in items if f.get('significant')),
        'sites_count': len(sites),
        'findings': items,
    }
