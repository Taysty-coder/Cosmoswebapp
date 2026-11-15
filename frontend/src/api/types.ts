/**
 * `POST /api/chat` sözleşmesi.
 *
 * Bu dosya ortak zemindir (backend'deki modellerle birebir eşleşmelidir):
 * değiştirmeden önce kullanıcıya sor. İstemci kodu Faz 2'de yazılacak.
 */
import type { VariableId } from '../analysis/types'
import type { EmissionsSelection } from '../emissions/types'
import type { FutureSelection } from '../future/types'
import type { ActiveView, BodyId, ChartContext, ChatRole, Finding, Source } from '../store/types'

export const CHAT_ENDPOINT = '/api/chat'
export const HEALTH_ENDPOINT = '/api/health'

export interface ChatHistoryItem {
  role: ChatRole
  text: string
}

/** ASTRA'nın cevabını ekrandaki duruma göre vermesi için gönderilen bağlam. */
export interface ChatContext {
  emissions?: EmissionsSelection | null
  /** Yeni Faz 5: Gelecek Laboratuvarı seçimi (ülkeler, senaryo, incelenen yıl). */
  future?: FutureSelection | null
  astronomyEventId?: string
  focusedBody: BodyId
  activeView: Exclude<ActiveView, 'astra'>
  chart: ChartContext | null
  /** Faz 4 eklemesi (onaylandı): seçili çalışma alanı, değişken ve aktif analiz. */
  site: string | null
  compareSite: string | null
  variable: VariableId | null
  analysis: AnalysisContext | null
}

/** Ekrandaki analizin özeti. Sayı taşımaz; ASTRA bulgulara kimlikleriyle atıf yapar (Faz 5). */
export interface AnalysisContext {
  findingIds: string[]
  periodStart: number
  periodEnd: number
  referenceStart: number
  referenceEnd: number
}

export interface ChatRequest {
  message: string
  history: ChatHistoryItem[]
  context: ChatContext
}

/**
 * Cevap SSE ile akar. Her olayın `event:` adı aşağıdaki `type` değeridir,
 * `data:` alanı da ilgili JSON gövdesidir. Sıra: sıfır veya daha fazla `text`,
 * ardından bir `commands`, bir `findings` (Faz 5, onaylandı) ve bir `sources`.
 */
export interface ChatTextEvent {
  type: 'text'
  delta: string
}

export interface ChatCommandsEvent {
  type: 'commands'
  /**
   * Bilerek `unknown[]`: LLM çıktısı güvenilmezdir ve çalıştırılmadan önce
   * `commands/executor.ts` içinde Zod şemasıyla doğrulanmak zorundadır.
   */
  commands: unknown[]
}

/** Bu cevapta araçların hesapladığı bulgular. Sayılar modelin metninden değil buradan okunur. */
export interface ChatFindingsEvent {
  type: 'findings'
  findings: Finding[]
}

export interface ChatSourcesEvent {
  type: 'sources'
  sources: Source[]
}

/** Onaylanan Faz 2 eklemesi: hata terminaldir; commands/sources gönderilmez. */
export interface ChatErrorEvent {
  type: 'error'
  code: string
  message: string
}

export type ChatStreamEvent =
  | ChatTextEvent | ChatCommandsEvent | ChatFindingsEvent | ChatSourcesEvent | ChatErrorEvent

export interface HealthResponse {
  status: 'ok'
  service: string
}
