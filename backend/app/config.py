"""Secrets are loaded by the server, never by frontend code or SDK auto-discovery."""
import os
from dataclasses import dataclass, field
from pathlib import Path

from dotenv import dotenv_values

ENV_PATH = Path(__file__).resolve().parents[1] / '.env'
DEFAULT_MODEL = 'gemini-3.8-flash'
# Asıl model aşırı yükteyken (503/504) kullanılır; boş bırakılırsa yedek yoktur.
DEFAULT_FALLBACK_MODEL = 'gemini-3.5-flash-lite'


@dataclass(frozen=True)
class Settings:
    api_key: str = field(default='', repr=False)
    model: str = DEFAULT_MODEL
    fallback_model: str = ''
    frontend_origin: str = 'http://localhost:5173'
    requests_per_minute: int = 10
    timeout_seconds: float = 90
    config_error: str = ''


def load_settings() -> Settings:
    values = {}
    error = ''
    try:
        if ENV_PATH.is_dir():
            error = 'backend/.env bir klasör. Bu konumda GEMINI_API_KEY içeren bir .env dosyası olmalı.'
        elif ENV_PATH.is_file():
            values = dotenv_values(ENV_PATH, interpolate=False, encoding='utf-8-sig')
    except (OSError, UnicodeError):
        error = 'Backend yapılandırması okunamıyor. backend/.env dosyasının erişimini kontrol edin.'
    return Settings(
        api_key=(values.get('GEMINI_API_KEY') or '').strip(),
        model=(os.getenv('GEMINI_MODEL') or values.get('GEMINI_MODEL') or DEFAULT_MODEL).strip(),
        fallback_model=(os.getenv('GEMINI_FALLBACK_MODEL') or values.get('GEMINI_FALLBACK_MODEL')
                        or DEFAULT_FALLBACK_MODEL).strip(),
        frontend_origin=os.getenv('FRONTEND_ORIGIN', 'http://localhost:5173'),
        config_error=error,
    )
