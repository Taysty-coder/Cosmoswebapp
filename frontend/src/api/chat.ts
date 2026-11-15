import { z } from 'zod'
import { commandSchema } from '../commands/schema'
import type { ChatMessage, CosmicState } from '../store/types'
import { useCosmicStore } from '../store/useCosmicStore'
import { CHAT_ENDPOINT, type ChatContext, type ChatRequest, type ChatStreamEvent } from './types'

export const MAX_MESSAGE_LENGTH = 2000
const STREAM_TIMEOUT_MS = 100_000
const sourceSchema = z.strictObject({
  title: z.string().min(1), kind: z.enum(['sample', 'nasa', 'owid', 'nex', 'astronomy']),
  url: z.string().url().refine((url) => /^https?:\/\//i.test(url)).optional(),
})
const findingSchema = z.strictObject({
  id: z.string().min(1).max(160).regex(/^[a-zA-Z0-9_:-]+$/),
  kind: z.enum(['trend', 'rate', 'comparison', 'case', 'relationship', 'emissions', 'projection', 'observation', 'outlook']),
  title: z.string().min(1), summary: z.string().min(1),
})
const eventSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('text'), delta: z.string() }),
  z.strictObject({ type: z.literal('commands'), commands: z.array(commandSchema).max(8) }),
  z.strictObject({ type: z.literal('findings'), findings: z.array(findingSchema).max(120) }),
  z.strictObject({ type: z.literal('sources'), sources: z.array(sourceSchema) }),
  z.strictObject({ type: z.literal('error'), code: z.string(), message: z.string() }),
])

/** POST + fetch is necessary: EventSource only supports GET. Handles split UTF-8/SSE frames. */
export async function* streamChat(request: ChatRequest, signal: AbortSignal): AsyncGenerator<ChatStreamEvent> {
  const response = await fetch(CHAT_ENDPOINT, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
    body: JSON.stringify(request), signal,
  })
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    const detail = body?.detail
    throw new Error(typeof detail?.message === 'string' ? detail.message :
      `AURA backend’e ulaşılamıyor veya istek reddedildi (HTTP ${response.status}).`)
  }
  if (!response.body || !response.headers.get('content-type')?.includes('text/event-stream')) {
    throw new Error('Backend geçerli bir sohbet akışı döndürmedi.')
  }
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let phase: 'text' | 'commands' | 'findings' | 'done' = 'text'
  try {
    while (true) {
      const { done, value } = await reader.read()
      buffer += done ? decoder.decode() : decoder.decode(value, { stream: true })
      if (buffer.length > 200_000) throw new Error('Sohbet akışı beklenen boyutu aştı.')
      let boundary: RegExpExecArray | null
      while ((boundary = /\r?\n\r?\n/.exec(buffer))) {
        const frame = buffer.slice(0, boundary.index)
        buffer = buffer.slice(boundary.index + boundary[0].length)
        const lines = frame.split(/\r?\n/)
        const data = lines.filter((line) => line.startsWith('data:')).map((line) => line.slice(5).trimStart()).join('\n')
        if (!data) continue // SSE comments / heartbeats.
        const eventName = lines.find((line) => line.startsWith('event:'))?.slice(6).trim()
        const parsed = eventSchema.safeParse(JSON.parse(data))
        if (!parsed.success || parsed.data.type !== eventName) throw new Error('Backend geçersiz bir sohbet olayı veya komut döndürdü.')
        const event = parsed.data
        if (event.type === 'error') throw new Error(event.message)
        if (event.type === 'text' && phase !== 'text') throw new Error('Sohbet olaylarının sırası geçersiz.')
        if (event.type === 'commands') {
          if (phase !== 'text') throw new Error('Sohbet komutları beklenmeyen sırada geldi.')
          phase = 'commands'
        }
        if (event.type === 'findings') {
          if (phase !== 'commands') throw new Error('Sohbet bulguları beklenmeyen sırada geldi.')
          phase = 'findings'
        }
        if (event.type === 'sources') {
          if (phase !== 'findings') throw new Error('Sohbet kaynakları beklenmeyen sırada geldi.')
          phase = 'done'
        }
        yield event
      }
      if (done) break
    }
    if (phase !== 'done' || buffer.trim()) throw new Error('Yanıt akışı tamamlanmadan kesildi. Lütfen tekrar deneyin.')
  } finally {
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}

/** Keep only successful, whole turns within the backend's history budget. */
export function buildHistory(messages: ChatMessage[]) {
  const history: ChatRequest['history'] = []
  let length = 0
  for (let i = messages.length - 1; i >= 1; i -= 2) {
    const assistant = messages[i]
    const user = messages[i - 1]
    if (assistant.role !== 'assistant' || user.role !== 'user' ||
        assistant.status !== 'complete' || user.status !== 'complete') continue
    if (assistant.text.length > 12000 || user.text.length > MAX_MESSAGE_LENGTH) continue
    if (length + user.text.length + assistant.text.length > 40000 || history.length >= 20) break
    history.unshift({ role: 'user', text: user.text }, { role: 'assistant', text: assistant.text })
    length += user.text.length + assistant.text.length
  }
  return history
}

export const MAX_FINDING_IDS = 40

type PublicFinding = z.infer<typeof findingSchema>

/** ui/citations.ts ile aynı ayrıştırma: köşeli parantez içinde virgülle ayrılmış kimlikler. */
function citedIds(answer: string): Set<string> {
  return new Set([...answer.matchAll(/\[([^[\]\n]{1,400})\]/g)].flatMap((match) => match[1].split(/[,;\s]+/)))
}

/**
 * Backend her istekte yalnızca o turda çalışan araçların bulgularını gönderir. Geçmiş
 * modele metin olarak gittiği için ASTRA önceki bir turda backend'in hesapladığı bulguya
 * aracı yeniden çağırmadan atıf yapabilir. Yanıtta geçen böyle kimlikler, aynı sohbette
 * daha önce gelmiş bulgulardan eklenir; hiç hesaplanmamış kimlik yine tanınmaz.
 */
export function withEarlierFindings(answer: string, current: PublicFinding[], messages: ChatMessage[]): PublicFinding[] {
  const merged = new Map(current.map((finding) => [finding.id, finding]))
  const cited = citedIds(answer)
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    for (const finding of messages[i].findings ?? []) {
      if (cited.has(finding.id) && !merged.has(finding.id)) merged.set(finding.id, finding)
    }
  }
  return [...merged.values()]
}

const YEAR_RANGE = /\b((?:19|20)\d{2})([–-])((?:19|20)\d{2})\b/g

/**
 * Model bazen bulgu özetindeki dönemi yanlış kopyalıyor (2001–2025 yerine 2001–2005 ya da
 * 2001–2001). Yanıttaki bir yıl aralığı hiçbir bulgu özetinde geçmiyorsa, aynı yılla başlayan
 * tek bir aralıkla düzeltilir: önce yanıtın atıf yaptığı bulgulara, yoksa tüm bulgulara bakılır.
 * Belirsiz durumda metne dokunulmaz; yeni yıl üretilmez, yalnızca kanıttaki aralık kullanılır.
 * Kullanıcının sorusunda geçen aralık korunur.
 */
export function fixYearRanges(answer: string, findings: PublicFinding[], question = ''): string {
  const ranges = (items: PublicFinding[]) => new Set(items.flatMap((finding) =>
    [...finding.summary.matchAll(YEAR_RANGE)].map(([, start, , end]) => `${start}–${end}`)))
  const known = ranges(findings)
  const cited = citedIds(answer)
  const citedRanges = ranges(findings.filter((finding) => cited.has(finding.id)))
  // Kullanıcının kendi sorduğu aralık (ör. 2001–2010) bilerek yazılmıştır; düzeltilmez.
  const asked = new Set([...question.matchAll(YEAR_RANGE)].map(([, start, , end]) => `${start}–${end}`))
  if (known.size === 0) return answer
  let changed = false
  const fixed = answer.replace(YEAR_RANGE, (match, start: string, dash: string, end: string) => {
    if (known.has(`${start}–${end}`) || asked.has(`${start}–${end}`)) return match
    const startsWith = (set: Set<string>) => [...set].filter((range) => range.startsWith(`${start}–`))
    const fromCited = startsWith(citedRanges)
    const candidates = fromCited.length > 0 ? fromCited : startsWith(known)
    if (candidates.length !== 1) return match
    changed = true
    return candidates[0].replace('–', dash)
  })
  // "2001–2001 ile 2001–2025" düzeltilince "2001–2025 ile 2001–2025" olur; tekrar tek aralığa iner.
  return changed ? fixed.replace(/\b(\d{4}[–-]\d{4}) (?:ile|ve) \1\b/g, '$1') : fixed
}

/** Seçili alan, değişken ve ekrandaki analizin bulgu kimlikleri: her ASTRA mesajıyla gider. */
export function buildChatContext(state: CosmicState): ChatContext {
  const activeView = state.activeView === 'astra' ? state.chatOriginView : state.activeView
  if (activeView === 'astronomy') return {
    focusedBody: 'earth', activeView: 'astronomy', chart: null,
    site: null, compareSite: null, variable: null, analysis: null,
  }
  if (activeView === 'emissions') return {
    focusedBody: 'earth', activeView: 'emissions', chart: null,
    site: null, compareSite: null, variable: null, analysis: null, emissions: state.emissionsSelection,
  }
  if (activeView === 'future') return {
    focusedBody: 'earth', activeView: 'future', chart: null,
    site: null, compareSite: null, variable: null, analysis: null, future: state.futureSelection,
  }
  const { result, comparison } = state.analysis
  let analysis: ChatContext['analysis'] = null
  if (result && state.selectedSiteId === result.site.id) {
    const shown = [result, ...(comparison && state.compareSiteId === comparison.b.site.id ? [comparison.b] : [])]
    const ids = [
      ...shown.flatMap((item) => [item.variables[state.variable].anomaly.id, item.variables[state.variable].trend.id]),
      ...shown.flatMap((item) => item.fingerprint.features.map((feature) => feature.id)),
      ...(shown.length === 2 && comparison ? comparison.features.map((feature) => feature.id) : []),
    ]
    analysis = {
      findingIds: [...new Set(ids)].slice(0, MAX_FINDING_IDS),
      periodStart: result.period.start_year, periodEnd: result.period.end_year,
      referenceStart: result.reference.start_year, referenceEnd: result.reference.end_year,
    }
  }
  return {
    focusedBody: state.focusedBody,
    activeView,
    chart: state.dataContext.chart,
    site: state.selectedSiteId, compareSite: state.compareSiteId,
    variable: state.selectedSiteId ? state.variable : null, analysis,
  }
}

export async function sendChatMessage(text: string, astronomyEventId?: string): Promise<void> {
  const message = text.trim()
  const store = useCosmicStore.getState()
  if (!message || store.chat.isLoading) return
  if (message.length > MAX_MESSAGE_LENGTH) {
    store.setChatError(`Mesaj en fazla ${MAX_MESSAGE_LENGTH} karakter olabilir.`)
    return
  }
  const request: ChatRequest = {
    message, history: buildHistory(store.chat.messages),
    context: { ...buildChatContext(store), ...(astronomyEventId && { astronomyEventId }) },
  }
  store.setChatError(null)
  store.setChatLoading(true)
  store.recordCommands([])
  const userId = store.addMessage({ role: 'user', text: message })
  const assistantId = store.addMessage({ role: 'assistant', text: '' })
  store.updateMessage(assistantId, { status: 'streaming' })
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), STREAM_TIMEOUT_MS)
  try {
    let commands: z.infer<typeof commandSchema>[] = []
    let sources: z.infer<typeof sourceSchema>[] = []
    let findings: z.infer<typeof findingSchema>[] = []
    let answer = ''
    for await (const event of streamChat(request, controller.signal)) {
      if (event.type === 'text') {
        answer += event.delta
        store.appendToMessage(assistantId, event.delta)
      } else if (event.type === 'commands') {
        commands = event.commands.map((command) => commandSchema.parse(command))
      } else if (event.type === 'findings') {
        findings = event.findings
      } else if (event.type === 'sources') {
        sources = event.sources
      }
    }
    if (!answer.trim()) throw new Error('AURA boş bir yanıt döndürdü. Lütfen tekrar deneyin.')
    // Commit only after a complete stream. Suggestions run only when the user clicks a card.
    store.recordCommands(commands)
    store.updateMessage(userId, { status: 'complete' })
    findings = withEarlierFindings(answer, findings, useCosmicStore.getState().chat.messages)
    const corrected = fixYearRanges(answer, findings, message)
    store.updateMessage(assistantId, { status: 'complete', sources, commands, findings, ...(corrected !== answer && { text: corrected }) })
  } catch (error) {
    store.updateMessage(userId, { status: 'error' })
    store.updateMessage(assistantId, { status: 'error' })
    store.setChatError(controller.signal.aborted ? 'AURA yanıtı zaman aşımına uğradı. Lütfen tekrar deneyin.' :
      error instanceof TypeError ? 'AURA backend’e bağlanılamadı. Backend’in çalıştığını kontrol edin.' :
      error instanceof Error ? error.message : 'AURA bağlantısı kesildi. Lütfen tekrar deneyin.')
  } finally {
    clearTimeout(timeout)
    store.setChatLoading(false)
  }
}
