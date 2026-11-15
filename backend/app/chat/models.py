from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

BodyId = Literal['sun', 'mercury', 'venus', 'earth', 'moon', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune']
PanelId = Literal['info', 'compare', 'data']
ActiveView = Literal['home', 'explore', 'data', 'discoveries', 'about', 'emissions', 'future', 'astronomy']
MAX_MESSAGE_LENGTH = 2000
MAX_HISTORY_ITEMS = 20


class StrictModel(BaseModel):
    model_config = ConfigDict(extra='forbid', strict=True)


class HistoryItem(StrictModel):
    role: Literal['user', 'assistant']
    text: str = Field(min_length=1, max_length=12000)


class ChartContext(StrictModel):
    datasetId: str = Field(min_length=1, max_length=64, pattern=r'^[a-zA-Z0-9][a-zA-Z0-9_-]*$')
    title: str = Field(min_length=1, max_length=200)


SiteId = Annotated[str, Field(min_length=1, max_length=64, pattern=r'^[a-z0-9][a-z0-9-]*$')]
FindingId = Annotated[str, Field(min_length=1, max_length=160, pattern=r'^[a-zA-Z0-9_:-]+$')]


class AnalysisContext(StrictModel):
    """Ekrandaki analizin özeti. Sayı taşımaz; bulgulara kimlikleriyle atıf yapılır (Faz 5)."""
    findingIds: list[FindingId] = Field(default_factory=list, max_length=40)
    periodStart: int = Field(ge=1900, le=2100)
    periodEnd: int = Field(ge=1900, le=2100)
    referenceStart: int = Field(ge=1900, le=2100)
    referenceEnd: int = Field(ge=1900, le=2100)


class EmissionsArgs(StrictModel):
    countries: list[Literal['TUR', 'CHN', 'EGY', 'USA']] = Field(min_length=1, max_length=4)
    start_year: int = Field(default=2001, ge=2001, le=2024)
    end_year: int = Field(default=2025, ge=2002, le=2025)
    metric: Literal['co2', 'co2_per_capita'] = 'co2'
    focus_year: int | None = Field(default=None, ge=2001, le=2025)


class ReductionArgs(StrictModel):
    countries: list[Literal['TUR', 'CHN', 'EGY', 'USA']] = Field(min_length=1, max_length=4)
    year: int = Field(ge=2001, le=2025)
    metric: Literal['co2', 'co2_per_capita'] = 'co2'


class ProjectionArgs(StrictModel):
    """Gelecek Laboratuvarı seçimi; `year` verilmezse hazırlanan bütün senaryo yılları."""
    countries: list[Literal['TUR', 'CHN', 'EGY', 'USA']] = Field(min_length=1, max_length=4)
    scenario: Literal['ssp126', 'ssp245', 'ssp370']
    year: int | None = Field(default=None, ge=2015, le=2100)


class ChatContext(StrictModel):
    focusedBody: BodyId = 'earth'
    activeView: ActiveView = 'home'
    chart: ChartContext | None = None
    # Faz 4: seçili çalışma alanı, değişken ve aktif analiz her mesajla gelir.
    site: SiteId | None = None
    compareSite: SiteId | None = None
    variable: Literal['T2M', 'PRECTOTCORR', 'NDVI'] | None = None
    analysis: AnalysisContext | None = None
    emissions: EmissionsArgs | None = None
    future: ProjectionArgs | None = None
    astronomyEventId: str | None = Field(default=None, min_length=1, max_length=80, pattern=r'^[a-z0-9-]+$')


class ChatRequest(StrictModel):
    message: str = Field(min_length=1, max_length=MAX_MESSAGE_LENGTH)
    history: list[HistoryItem] = Field(default_factory=list, max_length=MAX_HISTORY_ITEMS)
    context: ChatContext = Field(default_factory=ChatContext)

    @field_validator('message')
    @classmethod
    def nonempty(cls, value: str) -> str:
        if not value.strip():
            raise ValueError('Mesaj boş olamaz.')
        return value.strip()

    @field_validator('history')
    @classmethod
    def bounded_history(cls, value: list[HistoryItem]) -> list[HistoryItem]:
        if sum(len(item.text) for item in value) > 40000:
            raise ValueError('Sohbet geçmişi çok uzun.')
        return value


class Source(StrictModel):
    title: str
    url: str | None = None
    kind: Literal['nasa', 'sample', 'owid', 'nex']


VariableId = Literal['T2M', 'PRECTOTCORR', 'NDVI']


class ShowAnalysis(StrictModel):
    """Öneri kartı: tıklanınca arayüz bu alanı (ve varsa karşılaştırma alanını) analiz eder.

    `label` backend tarafından yazılır. `reason` modelden gelir ve sayı içeremez.
    """
    action: Literal['show_analysis']
    site: SiteId
    compareSite: SiteId | None = None
    variable: VariableId | None = None
    label: str = Field(min_length=1, max_length=200)
    reason: str | None = Field(default=None, max_length=200)


class Finding(StrictModel):
    """Araçların hesapladığı, kimlikli bulgu. Özet metnini Python üretir."""
    id: FindingId
    kind: Literal['trend', 'rate', 'comparison', 'case', 'relationship', 'emissions', 'projection', 'observation', 'outlook']
    title: str
    summary: str


# --- Araç girdileri (Gemini'den gelir; güvenilmez) ---------------------------------

class SiteArgs(StrictModel):
    site: SiteId


class OutlookArgs(StrictModel):
    site: SiteId
    variable: VariableId = 'T2M'
    target_year: int = Field(ge=1900, le=2100)


class CompareArgs(StrictModel):
    site_a: SiteId
    site_b: SiteId


class NoArgs(StrictModel):
    pass


class SuggestArgs(StrictModel):
    site: SiteId
    compare_site: SiteId | None = None
    variable: VariableId | None = None
    reason: str | None = Field(default=None, max_length=200)
