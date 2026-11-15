"""Ortak kaynak arayüzü: ham saklama, önbellek, zaman aşımı, tekrar deneme, eşzamanlılık sınırı."""
import hashlib
import json
import threading
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Protocol

import httpx

BACKEND_DIR = Path(__file__).resolve().parents[3]
DATA_DIR = BACKEND_DIR / 'data'
CONFIG_PATH = Path(__file__).resolve().parents[1] / 'pipeline.json'
SITES_PATH = Path(__file__).resolve().parents[1] / 'sites.json'
RETRY_STATUSES = {429, 500, 502, 503, 504}


def load_config() -> dict:
    return json.loads(CONFIG_PATH.read_text(encoding='utf-8'))


def load_sites() -> list[dict]:
    return json.loads(SITES_PATH.read_text(encoding='utf-8'))


class SourceError(Exception):
    """Kaynak yanıtı kullanılamaz; yanıt veri olarak kaydedilmez."""


@dataclass(frozen=True)
class SourceRequest:
    source: str
    site_id: str
    key: str  # önbellek dosya adı (uzantısız)
    url: str
    params: dict = field(default_factory=dict)
    headers: dict = field(default_factory=dict)

    @property
    def full_url(self) -> str:
        return str(httpx.URL(self.url, params=self.params))


@dataclass(frozen=True)
class Row:
    """Temiz aylık tablonun tek satırı. `value` eksikse None'dır, asla 0 değil."""
    site: str
    year: int
    month: int
    variable: str
    value: float | None
    unit: str
    source: str
    quality: float | None  # MODIS: geçerli piksel oranı (0–1); POWER: None
    flag: str  # ok | missing | low_quality


@dataclass
class DownloadResult:
    payloads: list[dict] = field(default_factory=list)
    failures: list[dict] = field(default_factory=list)


@dataclass
class CleanResult:
    rows: list[Row] = field(default_factory=list)
    duplicates: int = 0
    details: dict = field(default_factory=dict)


class Source(Protocol):
    name: str

    def download(self, site: dict, start_year: int, end_year: int) -> DownloadResult: ...
    def clean(self, site: dict, payloads: list[dict], start_year: int, end_year: int) -> CleanResult: ...


class RawStore:
    """Ham yanıtı bayt bayt saklar; yanında istek adresi ve indirme zamanı durur."""

    def __init__(self, root: Path):
        self.root = Path(root)

    def _paths(self, request: SourceRequest) -> tuple[Path, Path]:
        folder = self.root / request.source / request.site_id
        return folder / f'{request.key}.json', folder / f'{request.key}.meta.json'

    def load(self, request: SourceRequest) -> bytes | None:
        body, meta = self._paths(request)
        # Meta en son yazılır; yoksa kayıt yarım kalmıştır ve önbellek sayılmaz.
        if body.is_file() and meta.is_file():
            data = body.read_bytes()
            try:
                metadata = json.loads(meta.read_text(encoding='utf-8'))
            except (ValueError, OSError) as exc:
                raise SourceError(f'{request.key}: önbellek metadata okunamadı.') from exc
            if (metadata.get('sha256') != hashlib.sha256(data).hexdigest()
                    or metadata.get('bytes') != len(data)
                    or metadata.get('url') != request.full_url
                    or metadata.get('status') != 200):
                raise SourceError(f'{request.key}: önbellek bütünlüğü veya istek kimliği uyuşmuyor.')
            return data
        return None

    def save(self, request: SourceRequest, body: bytes, status: int) -> None:
        body_path, meta_path = self._paths(request)
        body_path.parent.mkdir(parents=True, exist_ok=True)
        tmp = body_path.with_suffix('.tmp')
        tmp.write_bytes(body)
        tmp.replace(body_path)
        meta = {'url': request.full_url, 'fetched_at': datetime.now(timezone.utc).isoformat(timespec='seconds'),
                'status': status, 'bytes': len(body), 'sha256': hashlib.sha256(body).hexdigest()}
        meta_path.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding='utf-8')


class HttpSource:
    """Adaptörlerin ortak HTTP davranışı. Alt sınıf `validate` ile yanıt yapısını denetler."""
    name = ''

    def __init__(self, config: dict, store: RawStore, client: httpx.Client | None = None,
                 offline: bool = False, sleep=time.sleep):
        self.config = config
        self.store = store
        self.offline = offline
        self.sleep = sleep
        self.client = client or httpx.Client(timeout=config['timeout_seconds'], follow_redirects=True)
        self.semaphore = threading.BoundedSemaphore(config['max_concurrency'])

    def validate(self, request: SourceRequest, payload) -> None:
        raise NotImplementedError

    def fetch(self, request: SourceRequest) -> dict:
        cached = self.store.load(request)
        if cached is not None:
            try:
                payload = json.loads(cached)
            except ValueError as exc:
                raise SourceError(f'{request.key}: önbellek JSON değil.') from exc
            self.validate(request, payload)
            return payload
        if self.offline:
            raise SourceError(f'{request.key}: önbellekte yok (çevrimdışı kip).')
        body, status = self._get(request)
        try:
            payload = json.loads(body)
        except ValueError as exc:
            raise SourceError(f'{request.key}: yanıt JSON değil.') from exc
        self.validate(request, payload)
        # Yalnızca 200 dönen ve yapısı doğrulanan yanıt diske yazılır.
        self.store.save(request, body, status)
        return payload

    def _get(self, request: SourceRequest) -> tuple[bytes, int]:
        attempts = self.config['max_retries'] + 1
        last = ''
        for attempt in range(attempts):
            if attempt:
                self.sleep(min(2 ** attempt, 30))
            try:
                with self.semaphore:
                    response = self.client.get(request.url, params=request.params, headers=request.headers)
            except httpx.HTTPError as exc:
                last = f'bağlantı hatası ({type(exc).__name__})'
                continue
            if response.status_code == 200:
                return response.content, 200
            last = f'HTTP {response.status_code}'
            if response.status_code not in RETRY_STATUSES:
                break
        raise SourceError(f'{request.key}: {last}.')
