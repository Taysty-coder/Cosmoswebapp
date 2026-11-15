from fastapi import APIRouter, HTTPException, Request
from pydantic import Field
from typing import Literal

from app.chat.models import StrictModel
from app.data.router import _data_dir
from .service import COUNTRIES, analyze, reductions as compute_reductions

router = APIRouter(prefix='/api/emissions')


class Comparison(StrictModel):
    countries: list[Literal['TUR', 'CHN', 'EGY', 'USA']] = Field(min_length=1, max_length=4)
    start_year: int = Field(default=2001, ge=1750, le=2100)
    end_year: int = Field(default=2025, ge=1750, le=2100)
    metric: Literal['co2', 'co2_per_capita'] = 'co2'


@router.get('/countries')
def countries():
    return [{'iso': iso, 'name': name} for iso, name in COUNTRIES.items()]


@router.post('/comparisons')
def comparisons(body: Comparison, request: Request):
    try:
        return analyze(_data_dir(request) / 'emissions' / 'emissions.sqlite',
                       body.countries, body.start_year, body.end_year, body.metric)
    except FileNotFoundError as exc:
        raise HTTPException(503, str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


class Reduction(StrictModel):
    countries: list[Literal['TUR', 'CHN', 'EGY', 'USA']] = Field(min_length=1, max_length=4)
    year: int = Field(ge=1750, le=2100)
    metric: Literal['co2', 'co2_per_capita'] = 'co2'


@router.post('/reductions')
def reductions(body: Reduction, request: Request):
    try:
        return compute_reductions(_data_dir(request) / 'emissions' / 'emissions.sqlite',
                                  body.countries, body.year, body.metric)
    except FileNotFoundError as exc:
        raise HTTPException(503, str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
