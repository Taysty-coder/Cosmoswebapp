import type { BodyId } from '../data/bodies'

export type { BodyId }

/** Kameranın o anki davranışı. */
export type CameraMode = 'overview' | 'focus' | 'compare'

/** Navigasyondaki sayfalar. Canvas kalıcıdır; görünüm değişince yalnızca içerik değişir. */
export type ActiveView = 'home' | 'explore' | 'data' | 'discoveries' | 'about'

/** `open_panel` komutuyla açılabilen paneller. */
export const PANEL_IDS = ['info', 'compare', 'data'] as const
export type PanelId = (typeof PANEL_IDS)[number]

/** Bir cevabın dayandığı kaynak. Örnek veri ile gerçek NASA verisi her zaman ayrışır. */
export interface Source {
  title: string
  url?: string
  kind: 'nasa' | 'sample'
}

export type ChatRole = 'user' | 'assistant'

export interface ChatMessage {
  id: string
  role: ChatRole
  text: string
  sources?: Source[]
  createdAt: number
}

export interface ChatState {
  /** Panel genişlemiş mi (kapalıyken küçük hologram panel görünür). */
  isOpen: boolean
  /** Panel tam ekran modunda mı. Tam ekran her zaman açık durumdur. */
  isFullscreen: boolean
  messages: ChatMessage[]
  isLoading: boolean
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
  focusedBody: BodyId
  compareTargets: BodyId[]
  cameraMode: CameraMode
  activeView: ActiveView
  activePanel: PanelId | null
  chat: ChatState
  dataContext: DataContext
}

export interface CosmicActions {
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
}

export type CosmicStore = CosmicState & CosmicActions
