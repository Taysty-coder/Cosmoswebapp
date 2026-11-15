from datetime import date as CivilDate
from typing import Literal

from pydantic import AwareDatetime, BaseModel

Category = Literal['meteor', 'eclipse', 'launch']
Precision = Literal['second', 'minute', 'hour', 'day', 'unknown']


class EventImage(BaseModel):
    url: str
    credit: str
    license: str
    licenseUrl: str


class AstronomyEvent(BaseModel):
    id: str
    title: str
    category: Category
    precision: Precision
    status: Literal['predicted', 'go', 'to_confirm', 'to_determine', 'hold',
                    'in_flight', 'deployed', 'success', 'partial_failure', 'failure']
    sourceName: str
    sourceUrl: str
    description: str | None = None
    date: CivilDate | None = None
    dateEnd: CivilDate | None = None
    activityStart: CivilDate | None = None
    activityEnd: CivilDate | None = None
    startTime: AwareDatetime | None = None
    endTime: AwareDatetime | None = None
    windowStart: AwareDatetime | None = None
    windowEnd: AwareDatetime | None = None
    windowSourceUrl: str | None = None
    peakTime: AwareDatetime | None = None
    peakEndTime: AwareDatetime | None = None
    lastUpdated: AwareDatetime | None = None
    location: str | None = None
    visibility: str | None = None
    observation: str | None = None
    provider: str | None = None
    mission: str | None = None
    rocket: str | None = None
    image: EventImage | None = None


class LaunchSnapshot(BaseModel):
    schemaVersion: int = 1
    checkedAt: AwareDatetime
    events: list[AstronomyEvent]
    hasMore: bool


class LaunchFeed(BaseModel):
    status: Literal['fresh', 'stale', 'unavailable']
    checkedAt: AwareDatetime | None = None
    hasMore: bool = False


class AstronomyFeed(BaseModel):
    events: list[AstronomyEvent]
    catalogYears: list[int]
    catalogReviewedOn: CivilDate
    launches: LaunchFeed
