"""Faz 3 uç noktaları: çalışma alanları, veri kapsamı ve aylık seriler."""
import json
from pathlib import Path

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

from .fetch import REPORT_JSON
from .quality import variable_info
from .sources.base import DATA_DIR, load_config, load_sites
from .store import DB_NAME, read_rows

router = APIRouter(prefix='/api')


def _data_dir(request: Request) -> Path:
    return getattr(request.app.state, 'data_dir', None) or DATA_DIR


def _error(status: int, code: str, message: str) -> JSONResponse:
    return JSONResponse(status_code=status, content={'detail': {'code': code, 'message': message}})


@router.get('/sites')
def sites():
    return {'sites': load_sites()}


@router.get('/data-coverage')
def data_coverage(request: Request):
    path = _data_dir(request) / REPORT_JSON
    if not path.is_file():
        return _error(503, 'data_unavailable', 'Veri henüz indirilmedi. Backend klasöründe '
                                               '`python -m app.data.fetch` komutunu çalıştırın.')
    return json.loads(path.read_text(encoding='utf-8'))


@router.get('/series')
def series(request: Request, site: str = '', variable: str = ''):
    variables = variable_info(load_config())
    if site not in {item['id'] for item in load_sites()}:
        return _error(404, 'unknown_site', 'Bilinmeyen çalışma alanı. Geçerli kimlikler için /api/sites.')
    if variable not in variables:
        return _error(404, 'unknown_variable', f'Bilinmeyen değişken. Geçerli değerler: {", ".join(variables)}.')
    rows = read_rows(_data_dir(request) / DB_NAME, site, variable)
    if not rows:
        return _error(503, 'data_unavailable', 'Bu alan ve değişken için indirilmiş veri yok.')
    info = variables[variable]
    return {'site': site, 'variable': variable, 'unit': rows[0].unit, 'source': rows[0].source,
            'aggregation': info['aggregation'],
            'quality_meaning': 'Geçerli piksel oranı (0–1)' if rows[0].quality is not None else None,
            'points': [{'year': r.year, 'month': r.month, 'value': r.value, 'quality': r.quality, 'flag': r.flag}
                       for r in rows]}
