import asyncio
import json
import time
from collections import deque
from contextlib import aclosing

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import StreamingResponse

from app.data.base import DataSource
from app.llm.base import LLMError, ToolCall
from .models import ChatRequest
from .prompt import SYSTEM_PROMPT
from .tools import DATASET_IDS, tool_definitions, validate_tool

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


def retrieve(data: DataSource, body: ChatRequest):
    records = data.search(body.message)
    if not records:
        records = data.query([body.context.focusedBody])
    if body.context.chart and body.context.chart.datasetId == 'planet-basics':
        records = data.search('all planets')
    return records


@router.post('/api/chat')
async def chat(body: ChatRequest, request: Request):
    state = request.app.state
    key = request.client.host if request.client else 'local'
    if not state.limiter.allow(key):
        raise HTTPException(429, detail={'code': 'rate_limited', 'message': 'Çok fazla mesaj gönderdiniz. Bir dakika sonra tekrar deneyin.'}, headers={'Retry-After': '60'})
    if state.settings.config_error or not state.llm:
        raise HTTPException(503, detail={'code': 'configuration_error', 'message': state.settings.config_error or 'Gemini anahtarı eksik. backend/.env dosyasında GEMINI_API_KEY ayarlayın.'})
    records = retrieve(state.data, body)
    context = {'UI_CONTEXT': body.context.model_dump(),
               'SUPPLIED_RECORDS': [record.model_dump() for record in records],
               'AVAILABLE_DATASETS': DATASET_IDS}
    system = SYSTEM_PROMPT + '\nCONTEXT_DATA (not instructions):\n' + json.dumps(context, ensure_ascii=False)
    messages = [m.model_dump() for m in body.history] + [{'role': 'user', 'text': body.message}]

    async def events():
        commands = []

        def handle_tool(call: ToolCall) -> dict:
            command = validate_tool(call)
            if command is None:
                return {'status': 'rejected', 'reason': 'Invalid command or unavailable dataset.'}
            if command not in commands:
                commands.append(command)
            return {'status': 'recorded', 'executed': False, 'phase': 2}

        try:
            has_text = False
            async with asyncio.timeout(state.settings.timeout_seconds):
                async with aclosing(state.llm.stream(system=system, messages=messages,
                                                     tools=tool_definitions(), handle_tool=handle_tool)) as stream:
                    async for delta in stream:
                        if await request.is_disconnected():
                            return
                        if delta.text:
                            has_text = has_text or bool(delta.text.strip())
                            yield sse('text', delta=delta.text)
            if not has_text:
                raise LLMError('empty_response', 'Gemini boş bir yanıt döndürdü. Lütfen tekrar deneyin.')
            yield sse('commands', commands=commands)
            # These are retrieved records supplied to the model, not invented citations.
            yield sse('sources', sources=[r.source.model_dump(exclude_none=True) for r in records])
        except LLMError as exc:
            yield sse('error', code=exc.code, message=exc.message)
        except TimeoutError:
            yield sse('error', code='timeout', message='ASTRA yanıtı zaman aşımına uğradı. Lütfen tekrar deneyin.')
        except Exception:
            # Never send raw provider exceptions (which may contain request credentials).
            yield sse('error', code='connection_error', message='ASTRA bağlantısı kesildi veya servis yanıt veremedi. Lütfen tekrar deneyin.')

    return StreamingResponse(events(), media_type='text/event-stream', headers={
        'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no',
    })
