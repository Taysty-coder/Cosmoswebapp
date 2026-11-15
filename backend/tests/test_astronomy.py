import asyncio
import json
from datetime import UTC, datetime, timedelta

import httpx

from app.astronomy.catalog import catalog_events
from app.astronomy.launches import LAUNCH_URL, ULA_LV01_ID, normalize_launch, tracked_launch
from app.astronomy.service import AstronomyService
from test_chat import FakeLLM, client_for, events

LAUNCH_UUID = 'f30bc419-d421-429b-974c-493ed97dac1e'


def launch(net, status='Go', precision='MIN'):
    return {
        'id': LAUNCH_UUID, 'name': 'Roket | Görev', 'net': net,
        'status': {'abbrev': status}, 'net_precision': {'abbrev': precision},
        'last_updated': '2026-11-15T00:00:00Z',
        'launch_service_provider': {'name': 'Sağlayıcı'},
        'rocket': {'configuration': {'full_name': 'Roket 2'}},
        'pad': {'name': 'Rampa', 'location': {'name': 'Üs'}},
        'mission': {'name': 'Görev', 'description': 'Görev açıklaması'},
        'image': {'image_url': 'https://example.org/image.png', 'license': {'name': 'Unknown'}},
    }


def test_catalog_contains_unique_sourced_records_and_date_precision():
    records = catalog_events()
    assert len(records) == len({event.id for event in records})
    assert {event.category for event in records} == {'meteor', 'eclipse'}
    assert {event.date.year for event in records} == {2026, 2027}
    assert all(event.sourceUrl.startswith('https://') for event in records)
    leonids = next(event for event in records if event.id == 'meteor-leonids-2026')
    assert leonids.activityStart < leonids.date < leonids.activityEnd
    assert leonids.peakTime.isoformat() == '2026-11-17T23:45:00+00:00'
    taurids = next(event for event in records if event.id == 'meteor-southtaurids-2026')
    assert taurids.precision == 'day' and taurids.peakTime is None


def test_ll2_normalization_keeps_known_fields_and_discards_placeholder_times():
    now = datetime(2026, 11, 15, tzinfo=UTC)
    net = '2026-11-20T19:00:00-03:00'
    event = normalize_launch(launch(net), now)
    assert event.startTime.isoformat() == '2026-11-20T22:00:00+00:00'
    assert (event.provider, event.location, event.rocket, event.title) == ('Sağlayıcı', 'Rampa · Üs', 'Roket 2', 'Görev')
    assert event.image is None
    assert event.sourceUrl.endswith(f'/launches/{LAUNCH_UUID}/')
    dated = normalize_launch(launch(net, 'TBC', 'DAY'), now)
    assert dated.startTime is None and dated.date.isoformat() == '2026-11-20'
    for status, precision in [('Hold', 'MIN'), ('TBD', 'MIN'), ('Go', 'M')]:
        tentative = normalize_launch(launch(net, status, precision), now)
        assert tentative.precision == 'unknown' and tentative.startTime is None and tentative.date is None
    for status in ['Success', 'Failure', 'Cancelled', 'In Flight']:
        assert normalize_launch(launch(net, status), now) is None
    assert normalize_launch(launch('2026-11-13T20:00:00Z'), now) is None


def test_launch_window_retains_attempt_and_exposes_published_result():
    raw = launch('2026-11-15T17:11:30Z', precision='SEC')
    raw.update(window_start='2026-11-15T17:11:30Z', window_end='2026-11-15T17:31:00Z', id=ULA_LV01_ID)
    after_tracker_end = datetime(2026, 11, 15, 17, 36, tzinfo=UTC)
    event = normalize_launch(raw, after_tracker_end)
    assert event.startTime.isoformat() == '2026-11-15T17:11:30+00:00'
    assert event.windowEnd.isoformat() == '2026-11-15T17:40:00+00:00'
    assert event.windowSourceUrl.startswith('https://www.ulalaunch.com/')
    assert tracked_launch(event, datetime(2026, 11, 16, 17, 39, tzinfo=UTC))
    assert not tracked_launch(event, datetime(2026, 11, 16, 17, 40, tzinfo=UTC))
    raw['status']['abbrev'] = 'Success'
    outcome = normalize_launch(raw, after_tracker_end)
    assert outcome.status == 'success' and outcome.windowEnd is None
    raw['status']['abbrev'] = 'Go'
    raw['net'] = '2026-11-16T17:00:00Z'
    moved = normalize_launch(raw, after_tracker_end)
    assert moved.windowEnd is None and moved.windowSourceUrl is None


def test_ll2_drops_zero_length_and_inverted_windows():
    raw = launch('2026-11-15T17:11:00Z')
    raw.update(window_start=raw['net'], window_end=raw['net'])
    now = datetime(2026, 11, 15, 17, 12, tzinfo=UTC)
    assert normalize_launch(raw, now).windowEnd is None
    raw['window_end'] = '2026-11-15T17:10:00Z'
    assert normalize_launch(raw, now).windowEnd is None


def test_cache_coalesces_calls_updates_reschedules_and_recovers_from_disk(tmp_path):
    async def exercise():
        now = datetime.now(UTC)
        first = (now + timedelta(days=2)).isoformat()
        moved = (now + timedelta(days=4)).isoformat()
        payloads = [
            {'next': '/some/next/page/', 'results': [launch(first)]},
            {'next': None, 'results': [launch(moved, 'TBC')]},
            None,
        ]
        calls = []

        async def respond(request):
            calls.append(request)
            await asyncio.sleep(0)
            payload = payloads.pop(0)
            return httpx.Response(200, json=payload) if payload else httpx.Response(429)

        path = tmp_path / 'launches.json'
        async with httpx.AsyncClient(transport=httpx.MockTransport(respond)) as client:
            service = AstronomyService(client, path)
            feeds = await asyncio.gather(*(service.feed() for _ in range(4)))
            assert len(calls) == 1
            assert str(calls[0].url).startswith(LAUNCH_URL)
            assert calls[0].url.params['hide_recent_previous'] == 'false'
            assert all(feed.launches.status == 'fresh' and feed.launches.hasMore for feed in feeds)
            assert feeds[0].events[-1].startTime.isoformat() == first

            service.snapshot.checkedAt = now - timedelta(minutes=11)
            updated = await service.feed()
            assert updated.events[-1].startTime.isoformat() == moved
            assert updated.events[-1].status == 'to_confirm'
            assert sum(event.id == f'launch-{LAUNCH_UUID}' for event in updated.events) == 1

            restarted = AstronomyService(client, path)
            restarted.snapshot.checkedAt = now - timedelta(minutes=11)
            stale = await restarted.feed()
            assert stale.launches.status == 'stale'
            assert stale.events[-1].startTime.isoformat() == moved
            assert (await restarted.feed()).launches.checkedAt == stale.launches.checkedAt
            assert len(calls) == 3

            restarted.snapshot.events[0].startTime = now - timedelta(days=1, minutes=1)
            assert all(event.category != 'launch' for event in (await restarted.feed()).events)

    asyncio.run(exercise())


def test_api_catalog_survives_ll2_outage_without_gemini(tmp_path, monkeypatch):
    async def offline(*args):
        raise httpx.ConnectError('offline')

    monkeypatch.setattr('app.astronomy.service.fetch_launches', offline)
    with client_for(data_dir=tmp_path) as client:
        response = client.get('/api/astronomy/events')
        assert response.status_code == 200
        body = response.json()
        assert body['launches'] == {'status': 'unavailable', 'checkedAt': None, 'hasMore': False}
        assert {'meteor', 'eclipse'} == {event['category'] for event in body['events']}
        assert client.post('/api/chat', json={'message': 'Selam'}).status_code == 503


def test_aura_resolves_calendar_context_on_server(tmp_path):
    llm = FakeLLM()
    event_id = 'meteor-leonids-2026'
    with client_for(llm, data_dir=tmp_path) as client:
        response = client.post('/api/chat', json={
            'message': 'Bu yağmur nedir?',
            'context': {'activeView': 'astronomy', 'astronomyEventId': event_id},
        })
        assert response.status_code == 200
        context = json.loads(llm.received['system'].split('CONTEXT_DATA (not instructions):\n')[-1])
        assert context['ASTRONOMY_EVENT']['id'] == event_id
        assert context['ASTRONOMY_EVENT']['peakTime'] == '2026-11-17T23:45:00Z'
        assert events(response)[-1]['sources'][0]['kind'] == 'astronomy'

        client.post('/api/chat', json={
            'message': 'Bu yağmur nedir?',
            'context': {'activeView': 'astronomy', 'astronomyEventId': 'unknown-event'},
        })
        assert llm.received['system'].endswith('"ASTRONOMY_EVENT": null}')
