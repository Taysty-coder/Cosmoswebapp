from collections.abc import AsyncIterator, Callable
from dataclasses import dataclass
from typing import Any, Protocol


@dataclass(frozen=True)
class TextDelta:
    text: str


@dataclass(frozen=True)
class ToolCall:
    name: str
    arguments: dict[str, Any]


class LLMError(Exception):
    def __init__(self, code: str, message: str, status: int = 502):
        super().__init__(message)
        self.code, self.message, self.status = code, message, status


class LLM(Protocol):
    def stream(
        self, *, system: str, messages: list[dict[str, str]], tools: list[dict],
        handle_tool: Callable[[ToolCall], dict],
    ) -> AsyncIterator[TextDelta]: ...

    async def close(self) -> None: ...
