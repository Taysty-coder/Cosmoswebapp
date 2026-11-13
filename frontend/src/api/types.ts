/**
 * `POST /api/chat` sözleşmesi.
 *
 * Bu dosya ortak zemindir (backend'deki modellerle birebir eşleşmelidir):
 * değiştirmeden önce kullanıcıya sor. İstemci kodu Faz 2'de yazılacak.
 */
import type { ActiveView, BodyId, ChartContext, ChatRole, Source } from '../store/types'

export const CHAT_ENDPOINT = '/api/chat'
export const HEALTH_ENDPOINT = '/api/health'

export interface ChatHistoryItem {
  role: ChatRole
  text: string
}

/** ASTRA'nın cevabını ekrandaki duruma göre vermesi için gönderilen bağlam. */
export interface ChatContext {
  focusedBody: BodyId
  activeView: ActiveView
  chart: ChartContext | null
}

export interface ChatRequest {
  message: string
  history: ChatHistoryItem[]
  context: ChatContext
}

/**
 * Cevap SSE ile akar. Her olayın `event:` adı aşağıdaki `type` değeridir,
 * `data:` alanı da ilgili JSON gövdesidir. Sıra: sıfır veya daha fazla `text`,
 * ardından bir `commands` ve bir `sources`.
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

export interface ChatSourcesEvent {
  type: 'sources'
  sources: Source[]
}

export type ChatStreamEvent = ChatTextEvent | ChatCommandsEvent | ChatSourcesEvent

export interface HealthResponse {
  status: 'ok'
  service: string
}
