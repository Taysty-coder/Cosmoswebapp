"""COSMIC COMMAND backend.

Faz 0: yalnızca sağlık kontrolü. /api/chat, LLM istemcisi ve veri katmanı
Faz 2'de eklenecek.
"""

from fastapi import FastAPI

SERVICE_NAME = "cosmic-command-backend"

app = FastAPI(title="COSMIC COMMAND API", version="0.0.0")


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": SERVICE_NAME}
