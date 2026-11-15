import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { executeCommand } from '../commands/executor'
import type { Command } from '../commands/schema'
import { useCosmicStore } from '../store/useCosmicStore'
import type { ChatMessage, Finding } from '../store/types'
import { ASTRA_GREETING } from './astra'
import { parseCitations } from './citations'
import { SuggestionChips } from './SuggestionChips'
import { unsupportedNumbers } from './numberAudit'
import './chat-answer.css'

const FINDING_KIND: Record<Finding['kind'], string> = {
  trend: 'Eğilim', rate: 'Oran', comparison: 'Karşılaştırma', case: 'Vaka', relationship: 'İlişki', emissions: 'CO₂', projection: 'Projeksiyon',
  observation: 'Gözlem özeti', outlook: 'Koşullu senaryo',
}

type Suggestion = Extract<Command, { action: 'show_analysis' }>

/** ASTRA'nın önerisi: tıklanınca alan seçilir, kamera gider ve analiz yüklenir. */
function SuggestionCard({ command }: { command: Suggestion }) {
  const sites = useCosmicStore((state) => state.sites)
  const active = useCosmicStore((state) =>
    state.selectedSiteId === command.site && state.compareSiteId === command.compareSite &&
    (command.variable === null || state.variable === command.variable))
  const known = [command.site, command.compareSite].every((id) => id === null || sites.some((site) => site.id === id))

  const run = () => {
    executeCommand(command)
    // Tam ekran sohbet analiz panelini örter; öneri çalışınca sonucu görünür kıl.
    const store = useCosmicStore.getState()
    if (window.matchMedia('(max-width: 1023px)').matches) store.closeChat()
    else if (store.chat.isFullscreen) store.setChatFullscreen(false)
  }

  return (
    <li>
      <button
        type="button" onClick={run} disabled={!known} aria-pressed={active}
        title={known ? 'Bu analizi aç' : 'Çalışma alanları yüklenemedi'}
        className={`w-full rounded-lg border px-3 py-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
          active ? 'border-cyan/70 bg-cyan/10' : 'border-electric/30 bg-electric/[0.06] hover:border-cyan/60 hover:bg-cyan/10'}`}
      >
        <span className="flex items-start gap-2 text-xs text-ice">
          <span aria-hidden="true" className="text-cyan">{active ? '✓' : '▸'}</span>
          <span className="min-w-0 flex-1">
            <span className="block font-medium">{command.label}</span>
            {command.reason && <span className="mt-0.5 block text-[11px] leading-snug text-metal">{command.reason}</span>}
            {active && <span className="mt-0.5 block text-[11px] text-cyan">Analiz panelinde açık</span>}
          </span>
        </span>
      </button>
    </li>
  )
}

function Bubble({ role, text, sources, commands, findings, status }: Pick<ChatMessage, 'role' | 'text' | 'sources' | 'commands' | 'findings' | 'status'>) {
  const isUser = role === 'user'
  const { parts, cited } = useMemo(
    () => (isUser ? { parts: [{ type: 'text' as const, text }], cited: [] } : parseCitations(text, findings)),
    [isUser, text, findings],
  )
  const suggestions = (commands ?? []).filter((command): command is Suggestion => command.action === 'show_analysis')
  const audit = !isUser && status === 'complete'
  const unchecked = audit ? unsupportedNumbers(text, findings) : []
  const auditedText = (chunk: string) => {
    if (!audit) return chunk
    const tokens = unsupportedNumbers(chunk, findings)
    let cursor = 0
    const rendered = tokens.map((token) => {
      const before = chunk.slice(cursor, token.start)
      cursor = token.end
      return <span key={token.start}>{before}<mark className="rounded bg-amber-300/20 px-0.5 text-amber-100" title="Bulgu özetlerinde doğrulanamadı; kanıtı kontrol edin">{token.text}</mark></span>
    })
    return <>{rendered}{chunk.slice(cursor)}</>
  }
  return (
    <li className={isUser ? 'flex justify-end' : 'flex justify-start'}>
      <div
        className={
          isUser
            ? 'max-w-[85%] rounded-2xl rounded-br-sm border border-electric/30 bg-electric/15 px-3.5 py-2 text-sm text-ice'
            : 'aura-answer text-sm text-ice/90'
        }
      >
        <span className="sr-only">{isUser ? 'Siz: ' : 'AURA: '}</span>
        {!isUser && status && <div className="aura-answer__byline" aria-hidden="true">
          <svg viewBox="0 0 20 20" fill="none"><path d="m10 2 2.1 5.9L18 10l-5.9 2.1L10 18l-2.1-5.9L2 10l5.9-2.1L10 2Z" stroke="currentColor" strokeWidth="1.2" /></svg>
          <span>AURA</span><span className="aura-answer__type">{cited.length ? 'Veriye dayalı analiz' : 'Araştırma asistanı'}</span>
        </div>}
        <span className="aura-answer__text whitespace-pre-wrap break-words">
          {parts.map((part, index) => part.type === 'text' ? <span key={index}>{auditedText(part.text)}</span> : (
            <sup key={index} title={`${part.finding.title}: ${part.finding.summary}`} className="mx-0.5 font-mono text-[10px] text-cyan">
              <span className="sr-only">kanıt </span>[{part.number}]
            </sup>
          ))}
        </span>
        {unchecked.length > 0 && <p role="status" className="mt-2 rounded border border-amber-300/30 p-2 text-xs text-amber-100">
          İşaretli sayılar bulgu özetlerinde doğrulanamadı; kanıtı kontrol edin. Bu denetim yalnızca sayı eşleşmesini kontrol eder.
        </p>}
        {!isUser && status === 'error' && <p className="mt-2 text-xs text-amber-200">Yanıt tamamlanamadı.</p>}
        {cited.length > 0 && (
          <div className="aura-answer__evidence mt-3 border-t border-electric/20 pt-3 text-xs">
            <p className="mb-1 font-mono tracking-wider text-metal uppercase">Kanıt · hesaplanan bulgular</p>
            <ol className="space-y-1.5">
              {cited.map((finding, index) => (
                <li key={finding.id} className="aura-answer__finding flex gap-2 leading-relaxed" data-kind={finding.kind}>
                  <span className="shrink-0 font-mono text-[10px] text-cyan" aria-hidden="true">[{index + 1}]</span>
                  <span className="min-w-0">
                    <span className="mr-1.5 rounded border border-metal/30 px-1 py-px text-[10px] text-metal">{FINDING_KIND[finding.kind]}</span>
                    <span className="text-ice">{finding.title}</span>
                    <span className="block text-ice/80">{finding.summary}</span>
                  </span>
                </li>
              ))}
            </ol>
            <p className="mt-1.5 text-[10px] text-metal">Bu sayıları analiz katmanı hesapladı; AURA üretmedi.</p>
          </div>
        )}
        {suggestions.length > 0 && (
          <div className="mt-3 border-t border-electric/20 pt-2">
            <p className="mb-1.5 font-mono text-xs tracking-wider text-metal uppercase">Önerilen analizler</p>
            <ul className="space-y-1.5">
              {suggestions.map((command, index) => <SuggestionCard key={index} command={command} />)}
            </ul>
          </div>
        )}
        {!!sources?.length && (
          <div className="mt-3 border-t border-electric/20 pt-2 text-xs text-metal">
            <p className="mb-1 font-mono uppercase tracking-wider">Veri kaynakları</p>
            <ul className="space-y-2">
              {sources.map((source, index) => (
                <li key={`${source.title}-${index}`}>
                  {source.url ? <a className="text-cyan underline underline-offset-2" href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a> : source.title}
                  {source.kind === 'sample' && <span className="ml-2 inline-block rounded border border-metal/30 px-1.5 py-0.5 text-[10px]">Örnek veri</span>}
                  {source.kind === 'nex' && <span className="ml-2 inline-block rounded border border-metal/30 px-1.5 py-0.5 text-[10px]">Model projeksiyonu</span>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </li>
  )
}

/** Genişlemiş paneldeki mesaj listesi. Yeni mesajlar ekran okuyucuya duyurulur. */
export function ChatMessages() {
  const messages = useCosmicStore((state) => state.chat.messages)
  const isLoading = useCosmicStore((state) => state.chat.isLoading)
  const scrollRef = useRef<HTMLDivElement>(null)
  const followLatest = useRef(true)
  const [showLatest, setShowLatest] = useState(false)
  useLayoutEffect(() => {
    const scroller = scrollRef.current
    if (!scroller) return
    // Panel opening/resizing changes the viewport without a new message.
    const observer = new ResizeObserver(() => {
      if (followLatest.current) scroller.scrollTop = scroller.scrollHeight
    })
    observer.observe(scroller)
    return () => observer.disconnect()
  }, [])
  // Son yanıt ASTRA'nın kendi öneri kartlarını taşıyorsa hazır sorular ikinci bir blok olarak eklenmez.
  const last = messages[messages.length - 1]
  const showFollowUps = messages.length > 0 && !isLoading &&
    !(last.commands ?? []).some((command) => command.action === 'show_analysis')

  useLayoutEffect(() => {
    const scroller = scrollRef.current
    if (scroller && followLatest.current) scroller.scrollTop = scroller.scrollHeight
  }, [messages, isLoading])

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
    <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3" tabIndex={0} aria-label="Sohbet"
      onScroll={(event) => {
        const element = event.currentTarget
        followLatest.current = element.scrollHeight - element.scrollTop - element.clientHeight < 48
        setShowLatest(!followLatest.current)
      }}>
      <ul role="log" aria-live="polite" aria-relevant="additions" className="flex flex-col gap-2.5">
        <Bubble role="assistant" text={ASTRA_GREETING} />
        {messages.length === 0 && <li className="flex justify-start"><SuggestionChips variant="chat" /></li>}
        {messages.map((message) => (
          (message.text || message.status === 'error') && <Bubble key={message.id} {...message} />
        ))}
        {showFollowUps && <li className="flex justify-start"><SuggestionChips variant="chat" /></li>}
        {isLoading && (
          <li className="flex items-center gap-2 px-1 text-xs text-metal">
            <span className="astra-loading-orbit" aria-hidden="true"><span /></span>
            AURA yanıt hazırlıyor…
          </li>
        )}
      </ul>
    </div>
    {showLatest && <button type="button" className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full border border-cyan/40 bg-space-black px-4 py-2 text-xs text-cyan shadow-lg"
      onClick={() => {
        followLatest.current = true
        if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight
        setShowLatest(false)
      }}>Son mesaja git ↓</button>}
    </div>
  )
}
