"""Composition point: replace this factory/adapter to switch LLM providers."""
from app.config import Settings
from .base import LLM


def create_llm(settings: Settings) -> LLM:
    from .gemini import GeminiLLM
    return GeminiLLM(settings.api_key, settings.model, settings.fallback_model)
