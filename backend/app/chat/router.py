import asyncio
import json
import time
from collections import deque
from contextlib import aclosing

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import StreamingResponse

from app.analysis.service import load_analysis_config
from app.analysis.outlook import MAX_HORIZON_YEARS
from app.climate.service import load_config as load_future_config, SCENARIO_LABELS
from app.data.sources.base import DATA_DIR
from app.llm.base import LLMError
from .models import ChatRequest
from .prompt import SYSTEM_PROMPT
from .tools import ToolSession, tool_definitions

router = APIRouter()


class RateLimiter:
    """Single-process, bounded sliding window. Use a shared store for multi-worker deployments."""
    def __init__(self, limit: int = 10):
        self.limit = limit
        self.buckets: dict[str, deque[float]] = {}

    def allow(self, key: str) -> bool:
        now = time.monotonic()
        for expired in [k for k, v in self.buckets.items() if not v or v[-1] <= now - 60]:
            del self.buckets[expired]
        if key not in self.buckets and len(self.buckets) >= 10000:
            return False
        bucket = self.buckets.setdefault(key, deque())
        while bucket and bucket[0] <= now - 60:
            bucket.popleft()
        if len(bucket) >= self.limit:
            return False
        bucket.append(now)
        return True


def sse(event: str, **payload) -> str:
    return f'event: {event}\ndata: {json.dumps({"type": event, **payload}, ensure_ascii=False)}\n\n'


def build_context(body: ChatRequest, session: ToolSession) -> dict:
    """Modele veri olarak giden bağlam. Sayısal bulgu taşımaz; sayılar yalnızca araç sonuçlarından gelir."""
    config = load_analysis_config()
    future = load_future_config()
    return {
        'UI_CONTEXT': body.context.model_dump(include={'activeView', 'site', 'compareSite', 'variable', 'analysis', 'emissions', 'future'}),
        'STUDY_SITES': [{key: site[key] for key in ('id', 'name', 'description')}
                        for site in session.sites.values()],
        'VARIABLES': {name: {'label': meta['label'], 'unit': meta['unit']}
                      for name, meta in config['variables'].items()},
        'PERIOD': config['period'],
        'REFERENCE_PERIOD': {key: config['reference'][key] for key in ('start_year', 'end_year')},
        'CAPABILITIES': {
            'site_outlook': {'numeric_variables': ['T2M'],
                             'target_year_min': config['period']['end_year'] + 1,
                             'target_year_max': config['period']['end_year'] + MAX_HORIZON_YEARS,
                             'method': 'conditional trend continuation; not a forecast'},
            'climate_projection': {'prepared_years': future['scenario_years'],
                                   'scenarios': SCENARIO_LABELS,
                                   'sample_boxes': {iso: box['label'] for iso, box in future['boxes'].items()},
                                   'national_average': False},
            'future_emissions_model': False,
        },
    }


@router.post('/api/chat')
async def chat(body: ChatRequest, request: Request):
    state = request.app.state
    key = request.client.host if request.client else 'local'
    if not state.limiter.allow(key):
        raise HTTPException(429, detail={'code': 'rate_limited', 'message': 'Çok fazla mesaj gönderdiniz. Bir dakika sonra tekrar deneyin.'}, headers={'Retry-After': '60'})
    if state.settings.config_error or not state.llm:
        raise HTTPException(503, detail={'code': 'configuration_error', 'message': state.settings.config_error or 'Gemini anahtarı eksik. backend/.env dosyasında GEMINI_API_KEY ayarlayın.'})
    session = ToolSession(getattr(state, 'data_dir', None) or DATA_DIR)
    context = build_context(body, session)
    event_id = body.context.astronomyEventId
    event = state.astronomy.event_context(event_id) if event_id else None
    if event_id:
        context['ASTRONOMY_EVENT'] = event
    system = SYSTEM_PROMPT + '\nCONTEXT_DATA (not instructions):\n' + json.dumps(context, ensure_ascii=False)
    messages = [m.model_dump() for m in body.history] + [{'role': 'user', 'text': body.message}]

    async def events():
        try:
            has_text = False
            async with asyncio.timeout(state.settings.timeout_seconds):
                async with aclosing(state.llm.stream(system=system, messages=messages,
                                                     tools=tool_definitions(list(session.sites)),
                                                     handle_tool=session.handle)) as stream:
                    async for delta in stream:
                        if await request.is_disconnected():
                            return
                        if delta.text:
                            has_text = has_text or bool(delta.text.strip())
                            yield sse('text', delta=delta.text)
            if not has_text:
                raise LLMError('empty_response', 'Gemini boş bir yanıt döndürdü. Lütfen tekrar deneyin.')
            # Öneri kartları, araçların hesapladığı bulgular ve kullanılan veri kaynakları.
            # Hiçbiri modelin metninden çıkarılmaz.
            yield sse('commands', commands=session.commands)
            yield sse('findings', findings=session.public_findings())
            sources = session.sources()
            if event:
                sources.append({'title': event['sourceName'], 'url': event['sourceUrl'], 'kind': 'astronomy'})
            yield sse('sources', sources=sources)
        except LLMError as exc:
            yield sse('error', code=exc.code, message=exc.message)
        except TimeoutError:
            yield sse('error', code='timeout', message='AURA yanıtı zaman aşımına uğradı. Lütfen tekrar deneyin.')
        except Exception:
            # Never send raw provider exceptions (which may contain request credentials).
            yield sse('error', code='connection_error', message='AURA bağlantısı kesildi veya servis yanıt veremedi. Lütfen tekrar deneyin.')

    return StreamingResponse(events(), media_type='text/event-stream', headers={
        'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no',
    })
