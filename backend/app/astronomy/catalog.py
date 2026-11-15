import json
from functools import lru_cache
from pathlib import Path

from .models import AstronomyEvent

CATALOG_REVIEWED_ON = '2026-11-15'
CATALOG_YEARS = [2026, 2027]


@lru_cache(maxsize=1)
def catalog_events() -> tuple[AstronomyEvent, ...]:
    data = json.loads(Path(__file__).with_name('catalog.json').read_text(encoding='utf-8'))
    return tuple(AstronomyEvent.model_validate(event) for event in data)
