from fastapi import APIRouter, Request

from .models import AstronomyFeed

router = APIRouter(prefix='/api/astronomy', tags=['astronomy'])


@router.get('/events', response_model=AstronomyFeed)
async def events(request: Request) -> AstronomyFeed:
    return await request.app.state.astronomy.feed()
