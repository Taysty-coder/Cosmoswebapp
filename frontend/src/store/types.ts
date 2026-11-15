import type { BodyId } from '../data/bodies'
import type { Command } from '../commands/schema'
import type { AnalysisState, Site, VariableId } from '../analysis/types'
import type { EmissionsSelection } from '../emissions/types'
import type { CountryInfo, FutureSelection } from '../future/types'
import type { Country } from '../emissions/types'

export type { BodyId }

/** Kameranın o anki davranışı. */
export type CameraMode = 'overview' | 'focus' | 'compare'

/** Navigasyondaki sayfalar. Canvas kalıcıdır; görünüm değişince yalnızca içerik değişir. */
export type ActiveView = 'home' | 'explore' | 'data' | 'discoveries' | 'about' | 'emissions' | 'future' | 'astra' | 'astronomy'

/** `open_panel` komutuyla açılabilen paneller. */
export const PANEL_IDS = ['info', 'compare', 'data'] as const
export type PanelId = (typeof PANEL_IDS)[number]

/** Alan kartının alt sayfasındaki sekmeler. */
export type SiteSheet = 'chart' | 'detail'

/**
 * Ülke kartının alt sayfasındaki sekmeler. "Projeksiyon" sekmesi `future` görünümüdür
 * (/future); diğerleri `emissions` görünümündedir (/co2).
 */
export type CountrySheet = 'chart' | 'table' | 'reduction' | 'projection'

/** Bir cevabın dayandığı kaynak. Örnek veri ile gerçek NASA verisi her zaman ayrışır. */
export interface Source {
  title: string
  url?: string
  kind: 'nasa' | 'sample' | 'owid' | 'nex' | 'astronomy'
}

/**
 * Backend'in hesapladığı, kimlikli bulgu. `summary` metnini (sayılar dahil) Python yazar;
 * arayüz ASTRA'nın atıf yaptığı bulguları kanıt olarak buradan gösterir.
 */
export interface Finding {
  id: string
  kind: 'trend' | 'rate' | 'comparison' | 'case' | 'relationship' | 'emissions' | 'projection' | 'observation' | 'outlook'
  title: string
  summary: string
}

export type ChatRole = 'user' | 'assistant'

export interface ChatMessage {
  id: string
  role: ChatRole
  text: string
  sources?: Source[]
  findings?: Finding[]
  commands?: Command[]
  status?: 'streaming' | 'complete' | 'error'
  createdAt: number
}

export interface ChatState {
  /** Panel genişlemiş mi (kapalıyken küçük hologram panel görünür). */
  isOpen: boolean
  /** Panel tam ekran modunda mı. Tam ekran her zaman açık durumdur. */
  isFullscreen: boolean
  messages: ChatMessage[]
  isLoading: boolean
  error: string | null
  /** Son cevabın doğrulanmış önerileri. Kendiliğinden çalışmaz; kullanıcı karta tıklayınca yürütülür. */
  pendingCommands: Command[]
}

/** Ekranda gösterilen grafiğin özeti; ASTRA'ya bağlam olarak gönderilir. */
export interface ChartContext {
  datasetId: string
  title: string
}

/** ASTRA'nın ve veri panellerinin paylaştığı aktif veri bağlamı. */
export interface DataContext {
  activeDatasetId: string | null
  chart: ChartContext | null
}

export interface CosmicState {
  emissionsSelection: EmissionsSelection
  futureSelection: FutureSelection
  focusedBody: BodyId
  compareTargets: BodyId[]
  cameraMode: CameraMode
  activeView: ActiveView
  /** Tam ekran AURA'nın açıldığı görünüm; soru bağlamı ve geri dönüş için korunur. */
  chatOriginView: Exclude<ActiveView, 'astra'>
  activePanel: PanelId | null
  chat: ChatState
  dataContext: DataContext

  /** Konfigürasyonda tanımlı sabit çalışma alanları (`/api/sites`). */
  sites: Site[]
  sitesStatus: 'idle' | 'loading' | 'ready' | 'error'
  /** Seçili çalışma alanı (A). Kamera buraya gider, analiz bunun için yüklenir. */
  selectedSiteId: string | null
  /** Karşılaştırılan ikinci alan (B). */
  compareSiteId: string | null
  /** Açıkken bir sonraki alan seçimi B alanını belirler. */
  compareMode: boolean
  /** Grafikte gösterilen değişken. */
  variable: VariableId
  analysisPanelOpen: boolean
  /**
   * Alan kartının alt sayfası (grafik ya da ayrıntı). Varsayılan kapalıdır; yalnızca
   * "Grafiği aç", "Ayrıntı", ikinci alan seçimi ya da ASTRA öneri kartıyla açılır.
   */
  siteSheet: SiteSheet | null
  /** Aktif analiz: 3D sahne, grafikler ve ASTRA aynı sonucu okur. */
  analysis: AnalysisState
  /** Ülkelerin örnek kutuları (`/api/future/countries`); Dünya'daki ülke işaretleri bunu okur. */
  countryCatalog: CountryInfo[]
  countryCatalogStatus: 'idle' | 'loading' | 'ready' | 'error'
  /** Ülke kartının alt sayfası; varsayılan kapalı. `future` görünümünde "projection" açıktır. */
  countrySheet: CountrySheet | null
}

export interface CosmicActions {
  setEmissionsSelection: (selection: EmissionsSelection) => void
  setFutureSelection: (selection: FutureSelection) => void
  /** Kamerayı bir gök cismine odaklar. */
  focusBody: (body: BodyId) => void
  /** Karşılaştırma moduna geçer ve karşılaştırma panelini açar. */
  compareBodies: (bodies: BodyId[]) => void
  setCameraMode: (mode: CameraMode) => void
  setActiveView: (view: ActiveView) => void
  openPanel: (panel: PanelId) => void
  closePanel: () => void
  /** Bir veri setini aktif bağlama alır ve veri panelini açar. */
  showDataset: (datasetId: string) => void
  setChart: (chart: ChartContext | null) => void

  openChat: () => void
  closeChat: () => void
  toggleChat: () => void
  /** Tam ekranı açar/kapatır. Açarken paneli de açar; kapatınca panel genişlemiş kalır. */
  setChatFullscreen: (isFullscreen: boolean) => void
  addMessage: (message: Pick<ChatMessage, 'role' | 'text' | 'sources'>) => string
  /** Akışla gelen metin parçasını var olan mesaja ekler. */
  appendToMessage: (id: string, delta: string) => void
  setChatLoading: (isLoading: boolean) => void
  setChatError: (error: string | null) => void
  updateMessage: (id: string, update: Partial<Pick<ChatMessage, 'text' | 'sources' | 'commands' | 'findings' | 'status'>>) => void
  recordCommands: (commands: Command[]) => void

  setSites: (sites: Site[]) => void
  setSitesStatus: (status: CosmicState['sitesStatus']) => void
  /** Bir alanı seçer. Karşılaştırma modunda ve A seçiliyken B alanını belirler. */
  selectSite: (siteId: string) => void
  /**
   * ASTRA öneri kartının yaptığı seçim: A alanı, isteğe bağlı B alanı ve değişken tek adımda.
   * Bilinmeyen alan ya da aynı alanın iki kez verilmesi durumunda hiçbir şey değişmez.
   */
  showAnalysis: (siteId: string, compareSiteId: string | null, variable: VariableId | null) => void
  setCompareMode: (compareMode: boolean) => void
  setVariable: (variable: VariableId) => void
  setAnalysis: (analysis: AnalysisState) => void
  openAnalysisPanel: () => void
  /** Alt sayfayı bir sekmede açar ya da kapatır (null). */
  setSiteSheet: (sheet: SiteSheet | null) => void
  /** Paneli kapatır ve seçimi temizler; kamera genel görünüme döner. */
  closeAnalysisPanel: () => void

  setCountryCatalog: (countries: CountryInfo[]) => void
  setCountryCatalogStatus: (status: CosmicState['countryCatalogStatus']) => void
  /**
   * Ülke seçimini değiştirir; CO₂ ve projeksiyon seçimleri birlikte güncellenir.
   * Son seçili ülke kaldırılamaz.
   */
  toggleCountry: (iso: Country) => void
  /** Ülke alt sayfasını bir sekmede açar ya da kapatır; Projeksiyon sekmesi `future` görünümüdür. */
  setCountrySheet: (sheet: CountrySheet | null) => void
}

export type CosmicStore = CosmicState & CosmicActions
