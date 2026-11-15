from typing import Literal

from fastapi import APIRouter, HTTPException, Request
from pydantic import Field

from app.chat.models import StrictModel
from app.data.router import _data_dir
from .service import catalog, projections as compute_projections

router = APIRouter(prefix='/api/future')


class Projection(StrictModel):
    countries: list[Literal['TUR', 'CHN', 'EGY', 'USA']] = Field(min_length=1, max_length=4)
    scenarios: list[Literal['ssp126', 'ssp245', 'ssp370']] = Field(min_length=1, max_length=3)


@router.get('/countries')
def countries():
    return catalog()


@router.post('/projections')
def projections(body: Projection, request: Request):
    try:
        return compute_projections(_data_dir(request) / 'climate' / 'climate.sqlite', body.countries, body.scenarios)
    except FileNotFoundError as exc:
        raise HTTPException(503, str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
