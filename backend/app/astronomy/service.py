import asyncio
import logging
import os
from contextlib import suppress
from datetime import UTC, datetime, timedelta
from pathlib import Path
from tempfile import NamedTemporaryFile

import httpx
from pydantic import ValidationError

from .catalog import CATALOG_REVIEWED_ON, CATALOG_YEARS, catalog_events
from .launches import fetch_launches, tracked_launch
from .models import AstronomyFeed, LaunchFeed, LaunchSnapshot

REFRESH_INTERVAL = timedelta(minutes=10)
RETRY_INTERVAL = timedelta(minutes=5)
CACHE_SCHEMA_VERSION = 2
logger = logging.getLogger(__name__)


class AstronomyService:
    def __init__(self, client: httpx.AsyncClient, cache_path: Path):
        self.client = client
        self.cache_path = cache_path
        self.lock = asyncio.Lock()
        self.retry_after = datetime.min.replace(tzinfo=UTC)
        try:
            self.snapshot = LaunchSnapshot.model_validate_json(cache_path.read_bytes())
        except (OSError, ValidationError):
            self.snapshot = None

    def _save(self, snapshot: LaunchSnapshot) -> None:
        temporary = None
        try:
            self.cache_path.parent.mkdir(parents=True, exist_ok=True)
            with NamedTemporaryFile(dir=self.cache_path.parent, delete=False) as file:
                temporary = Path(file.name)
                file.write(snapshot.model_dump_json().encode('utf-8'))
            os.replace(temporary, self.cache_path)
        except OSError as error:
            logger.warning('Launch cache write failed (%s)', type(error).__name__)
        finally:
            if temporary is not None:
                with suppress(OSError):
                    temporary.unlink(missing_ok=True)

    def _fresh(self, now: datetime) -> bool:
        return (self.snapshot is not None and self.snapshot.schemaVersion == CACHE_SCHEMA_VERSION
                and now - self.snapshot.checkedAt < REFRESH_INTERVAL)

    async def _refresh(self) -> None:
        async with self.lock:
            now = datetime.now(UTC)
            if self._fresh(now) or now < self.retry_after:
                return
            try:
                async with asyncio.timeout(6):
                    events, has_more = await fetch_launches(self.client, now)
                self.snapshot = LaunchSnapshot(schemaVersion=CACHE_SCHEMA_VERSION, checkedAt=datetime.now(UTC),
                                               events=events, hasMore=has_more)
                await asyncio.to_thread(self._save, self.snapshot)
            except (httpx.HTTPError, ValueError, TimeoutError) as error:
                self.retry_after = datetime.now(UTC) + RETRY_INTERVAL
                logger.warning('Launch feed refresh failed (%s)', type(error).__name__)

    async def feed(self) -> AstronomyFeed:
        await self._refresh()
        now = datetime.now(UTC)
        snapshot = self.snapshot
        launches = LaunchFeed(status='unavailable')
        events = list(catalog_events())
        if snapshot is not None:
            launches = LaunchFeed(
                status='fresh' if self._fresh(now) else 'stale',
                checkedAt=snapshot.checkedAt, hasMore=snapshot.hasMore,
            )
            events.extend(event for event in snapshot.events if tracked_launch(event, now))
        return AstronomyFeed(events=events, catalogYears=CATALOG_YEARS,
                             catalogReviewedOn=CATALOG_REVIEWED_ON, launches=launches)

    def event_context(self, event_id: str) -> dict | None:
        now = datetime.now(UTC)
        snapshot = self.snapshot
        candidates = (*catalog_events(), *(snapshot.events if snapshot else ()))
        for event in candidates:
            if event.id != event_id:
                continue
            if event.category == 'launch' and not tracked_launch(event, now):
                return None
            details = event.model_dump(mode='json', exclude_none=True, exclude={'image'})
            if event.category == 'launch' and snapshot:
                details['feedStatus'] = 'fresh' if self._fresh(now) else 'stale'
                details['feedCheckedAt'] = snapshot.checkedAt.isoformat()
            return details
        return None
