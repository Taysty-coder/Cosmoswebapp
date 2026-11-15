"""COSMIC COMMAND Phase 2: streaming ASTRA chat."""
import os
from contextlib import asynccontextmanager
from dataclasses import replace

import httpx
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.analysis.router import router as analysis_router
from app.astronomy.router import router as astronomy_router
from app.astronomy.service import AstronomyService
from app.chat.router import RateLimiter, router
from app.climate.router import router as future_router
from app.config import Settings, load_settings
from app.data.router import router as data_router
from app.data.sample import SampleAdapter
from app.data.sources.base import DATA_DIR
from app.emissions.router import router as emissions_router
from app.llm import create_llm

SERVICE_NAME = "cosmic-command-backend"

def create_app(settings: Settings | None = None, llm=None, data=None, data_dir=None) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        config = settings if settings is not None else load_settings()
        app.state.settings = config
        app.state.llm = llm
        if llm is None and config.api_key and not config.config_error:
            try:
                app.state.llm = create_llm(config)
            except Exception:
                app.state.settings = replace(config, config_error='Gemini istemcisi başlatılamadı. Backend yapılandırmasını ve bağımlılıklarını kontrol edin.')
        app.state.data = data if data is not None else SampleAdapter()
        app.state.limiter = RateLimiter(config.requests_per_minute)
        try:
            async with httpx.AsyncClient(timeout=5) as launch_client:
                app.state.astronomy = AstronomyService(launch_client, (data_dir or DATA_DIR) / 'launches-v2.3.json')
                yield
        finally:
            if app.state.llm:
                await app.state.llm.close()

    app = FastAPI(title='COSMIC COMMAND API', version='0.2.0', lifespan=lifespan)
    origin = settings.frontend_origin if settings else os.getenv('FRONTEND_ORIGIN', 'http://localhost:5173')
    app.add_middleware(CORSMiddleware, allow_origins=[origin], allow_methods=['GET', 'POST'],
                       allow_headers=['Content-Type'], allow_credentials=False)

    @app.exception_handler(RequestValidationError)
    async def invalid_request(request: Request, _exc: RequestValidationError):
        message = 'İstek geçersiz. Mesaj 1–2000 karakter, geçmiş en fazla 20 mesaj/40000 karakter olmalı; bağlam alanlarını kontrol edin.'
        if not request.url.path.startswith('/api/chat'):
            message = 'İstek geçersiz. Gönderilen alanları ve çalışma alanı kimliklerini kontrol edin.'
        return JSONResponse(status_code=422, content={'detail': {'code': 'invalid_request', 'message': message}})

    @app.get('/api/health')
    def health() -> dict[str, str]:
        return {'status': 'ok', 'service': SERVICE_NAME}

    app.state.data_dir = data_dir
    app.include_router(router)
    app.include_router(data_router)
    app.include_router(analysis_router)
    app.include_router(emissions_router)
    app.include_router(future_router)
    app.include_router(astronomy_router)
    return app


app = create_app()
