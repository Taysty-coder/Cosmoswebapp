from datetime import UTC, datetime, timedelta
from typing import Any
from uuid import UUID

import httpx

from .models import AstronomyEvent, EventImage

LAUNCH_URL = 'https://ll.thespacedevs.com/2.3.0/launches/upcoming/'
SOURCE = 'The Space Devs · Launch Library 2'
OUTCOMES = {
    'In Flight': 'in_flight', 'Deployed': 'deployed', 'Success': 'success',
    'Partial Failure': 'partial_failure', 'Failure': 'failure',
}
STATUSES = {'Go': 'go', 'TBC': 'to_confirm', 'TBD': 'to_determine', 'Hold': 'hold', **OUTCOMES}
PRECISION = {'SEC': 'second', 'MIN': 'minute', 'HR': 'hour', 'DAY': 'day'}
# Kayıt, yalnızca kaynaklar arasında doğrulanan bu fırlatma denemesine uygulanır.
ULA_LV01_ID = 'ef9850ad-1096-425b-9d27-f7bbd186e61a'
ULA_LV01_NET = datetime(2026, 11, 15, 17, 11, 30, tzinfo=UTC)
ULA_LV01_SOURCE = 'https://www.ulalaunch.com/missions/next-launch/vulcan-leo-1'
UNRESOLVED_RETENTION = timedelta(hours=24)
# Restrict reuse to explicitly identified public-domain and unmodified CC BY/SA photos.
PUBLIC_DOMAIN = {
    'https://creativecommons.org/publicdomain/zero/1.0/',
    'https://creativecommons.org/publicdomain/mark/1.0/',
}
CREATIVE_COMMONS = {
    f'https://creativecommons.org/licenses/{license}/{version}/'
    for license in ('by', 'by-sa')
    for version in ('2.0', '2.5', '3.0', '4.0')
}


def obj(value: Any) -> dict:
    return value if isinstance(value, dict) else {}


def label(value: Any) -> str | None:
    return value.strip() if isinstance(value, str) and value.strip() else None


def timestamp(value: Any) -> datetime | None:
    if not isinstance(value, str):
        return None
    try:
        result = datetime.fromisoformat(value)
        return result.astimezone(UTC) if result.tzinfo else None
    except ValueError:
        return None


def image_for(value: Any) -> EventImage | None:
    data = obj(value)
    license = obj(data.get('license'))
    link = label(license.get('link'))
    url = label(data.get('image_url'))
    credit = label(data.get('credit'))
    if data.get('single_use') is not False or not url or not credit or not link:
        return None
    normalized = link.rstrip('/') + '/'
    if normalized not in PUBLIC_DOMAIN | CREATIVE_COMMONS:
        return None
    if not url.startswith('https://thespacedevs-prod.nyc3.digitaloceanspaces.com/'):
        return None
    return EventImage(url=url, credit=credit, license=label(license.get('name')) or normalized, licenseUrl=normalized)


def tracked_launch(event: AstronomyEvent, now: datetime) -> bool:
    if event.startTime is not None:
        last_attempt = event.windowEnd or event.startTime
        return last_attempt + UNRESOLVED_RETENTION > now
    if event.date is not None:
        return event.date >= (now - timedelta(hours=12)).date()
    return True


def normalize_launch(raw: dict, now: datetime) -> AstronomyEvent | None:
    status = STATUSES.get(label(obj(raw.get('status')).get('abbrev')))
    title = label(raw.get('name'))
    if not status or not title:
        return None

    try:
        launch_id = str(UUID(str(raw.get('id'))))
    except ValueError:
        return None

    net = timestamp(raw.get('net'))
    precision = PRECISION.get(label(obj(raw.get('net_precision')).get('abbrev')), 'unknown')
    recorded = status in OUTCOMES.values()
    dated = net is not None and status not in {'hold', 'to_determine'} and precision != 'unknown'
    if recorded and (not dated or net > now):
        return None
    timed = dated and precision != 'day'
    window_start = timestamp(raw.get('window_start')) if timed and not recorded else None
    window_end = timestamp(raw.get('window_end')) if timed and not recorded else None
    window_source = None
    if (launch_id == ULA_LV01_ID and status == 'go' and net == ULA_LV01_NET
            and window_end == datetime(2026, 11, 15, 17, 31, tzinfo=UTC)):
        window_start = datetime(2026, 11, 15, 17, 11, tzinfo=UTC)
        window_end = datetime(2026, 11, 15, 17, 40, tzinfo=UTC)
        window_source = ULA_LV01_SOURCE
    if not (window_start and window_end and net and window_start <= net < window_end):
        window_start = window_end = None

    mission = obj(raw.get('mission'))
    pad = obj(raw.get('pad'))
    configuration = obj(obj(raw.get('rocket')).get('configuration'))
    location = ' · '.join(dict.fromkeys(filter(None, (
        label(pad.get('name')), label(obj(pad.get('location')).get('name')),
    ))))

    event = AstronomyEvent(
        id=f'launch-{launch_id}', title=label(mission.get('name')) or title,
        category='launch', precision=precision if dated else 'unknown', status=status,
        startTime=net if timed else None,
        windowStart=window_start, windowEnd=window_end, windowSourceUrl=window_source,
        date=net.date() if dated and net and precision == 'day' else None,
        provider=label(obj(raw.get('launch_service_provider')).get('name')),
        mission=label(mission.get('name')), rocket=label(configuration.get('full_name')) or label(configuration.get('name')),
        description=label(mission.get('description')), location=location or None,
        image=image_for(raw.get('image')), sourceName=SOURCE,
        sourceUrl=f'https://ll.thespacedevs.com/2.3.0/launches/{launch_id}/',
        lastUpdated=timestamp(raw.get('last_updated')),
    )
    return event if tracked_launch(event, now) else None


async def fetch_launches(client: httpx.AsyncClient, now: datetime) -> tuple[list[AstronomyEvent], bool]:
    response = await client.get(LAUNCH_URL, params={
        'mode': 'normal', 'format': 'json', 'hide_recent_previous': 'false',
        'ordering': 'net', 'limit': 50,
    })
    response.raise_for_status()
    payload = response.json()
    if not isinstance(payload, dict) or not isinstance(payload.get('results'), list) or 'next' not in payload:
        raise ValueError('Unexpected Launch Library 2 response')
    events = {}
    for entry in payload['results']:
        if not isinstance(entry, dict) or not {'id', 'name', 'status', 'net', 'net_precision'} <= entry.keys():
            raise ValueError('Unexpected Launch Library 2 launch')
        if event := normalize_launch(entry, now):
            events[event.id] = event
    return list(events.values()), bool(payload['next'])
