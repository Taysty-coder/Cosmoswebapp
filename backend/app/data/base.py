from typing import Protocol
from pydantic import Field
from app.chat.models import BodyId, Source, StrictModel


class BodyRecord(StrictModel):
    id: BodyId
    name: str
    aliases: list[str]
    category: str
    mean_radius_km: float = Field(gt=0)
    sample: bool
    source: Source


class DataSource(Protocol):
    def search(self, text: str) -> list[BodyRecord]: ...
    def query(self, ids: list[str]) -> list[BodyRecord]: ...
