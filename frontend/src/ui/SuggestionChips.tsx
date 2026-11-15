import { useMemo, type MouseEvent } from 'react'
import { sendChatMessage } from '../api/chat'
import { useCosmicStore } from '../store/useCosmicStore'
import { buildSuggestions, suggestionHeading, type Suggestion, type SuggestionContext } from './suggestions'
import './suggestions.css'

/** Store'daki seçimden öneri bağlamını kurar; seçim değişince öneriler anında yenilenir. */
export function useSuggestions(): { heading: string; items: Suggestion[]; selectionKey: string } {
  const view = useCosmicStore((state) => state.activeView)
  const chatOriginView = useCosmicStore((state) => state.chatOriginView)
  const activeView = view === 'astra' ? chatOriginView : view
  const sites = useCosmicStore((state) => state.sites)
  const selectedSiteId = useCosmicStore((state) => state.selectedSiteId)
  const compareSiteId = useCosmicStore((state) => state.compareSiteId)
  const variable = useCosmicStore((state) => state.variable)
  const result = useCosmicStore((state) => state.analysis.result)
  const emissions = useCosmicStore((state) => state.emissionsSelection)
  const future = useCosmicStore((state) => state.futureSelection)

  return useMemo(() => {
    const name = (id: string | null) => sites.find((site) => site.id === id)?.name ?? null
    const context: SuggestionContext = {
      activeView,
      siteName: name(selectedSiteId),
      compareSiteName: name(compareSiteId),
      variable,
      period: result && result.site.id === selectedSiteId
        ? { start: result.period.start_year, end: result.period.end_year } : null,
      countries: activeView === 'future' ? future.countries : emissions.countries,
      startYear: emissions.start_year,
      endYear: emissions.end_year,
      scenario: future.scenario,
      projectionYear: future.year,
    }
    return {
      heading: suggestionHeading(context),
      items: buildSuggestions(context),
      selectionKey: [activeView, selectedSiteId ?? '', compareSiteId ?? '', variable,
        context.countries.join('+'), future.scenario, future.year].join('|'),
    }
  }, [activeView, sites, selectedSiteId, compareSiteId, variable, result, emissions, future])
}

const TOPIC_LABELS: Record<Suggestion['topic'], string> = {
  evidence: 'Veriyi anla', connections: 'Bağlantıları keşfet', outlook: 'Geleceğe bak',
}

function SuggestionIcon({ topic }: { topic: Suggestion['topic'] }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {topic === 'evidence' && <><path d="M3 3v14h14M6 13V9m4 4V5m4 8V8" /></>}
      {topic === 'connections' && <><circle cx="5" cy="6" r="2.2" /><circle cx="15" cy="5" r="2.2" /><circle cx="11" cy="15" r="2.2" /><path d="m7.2 5.8 5.6-.6m-6.6 2.7 3.6 5.2m4.4-5.9-2.4 5.6" /></>}
      {topic === 'outlook' && <><path d="M3 14.5 8 10l4 2 5-7M12.5 5H17v4.5" /><path d="M3 17h14" opacity=".4" /></>}
    </svg>
  )
}

/**
 * Seçime göre üç ASTRA önerisi. Tıklanınca sohbet açılır ve soru gönderilir; tıklanmadan
 * hiçbir istek gitmez.
 *
 * `chat`: açık sohbette, mesaj listesinin içinde başlıklı blok.
 * `compact`: küçük sohbette, giriş satırının üstünde tek satır (yana kaydırılır).
 */
export function SuggestionChips({ variant }: { variant: 'chat' | 'compact' }) {
  const { heading, items } = useSuggestions()
  const isLoading = useCosmicStore((state) => state.chat.isLoading)
  const openChat = useCosmicStore((state) => state.openChat)

  const ask = (event: MouseEvent, suggestion: Suggestion) => {
    event.stopPropagation()
    openChat()
    void sendChatMessage(suggestion.message)
  }
  const button = (suggestion: Suggestion, compact: boolean) => (
    <button
      key={suggestion.id} type="button" disabled={isLoading} title={suggestion.message}
      aria-label={`AURA önerisi: ${suggestion.label}`}
      onClick={(event) => ask(event, suggestion)} className="aura-suggestion" data-topic={suggestion.topic}
    >
      <span className="aura-suggestion-icon"><SuggestionIcon topic={suggestion.topic} /></span>
      <span className="aura-suggestion-content">
        {!compact && <span className="aura-suggestion-topic">{TOPIC_LABELS[suggestion.topic]}</span>}
        <span className="aura-suggestion-label">{suggestion.label}</span>
        {!compact && <span className="aura-suggestion-detail">{suggestion.detail}</span>}
      </span>
      {!compact && <span className="aura-suggestion-arrow" aria-hidden="true">↗</span>}
    </button>
  )

  if (variant === 'compact') {
    return (
      <div role="group" aria-label="AURA önerileri" className="suggestion-row aura-suggestions-compact">
        {items.map((item) => button(item, true))}
      </div>
    )
  }
  return (
    <div className="aura-suggestions">
      <div className="aura-suggestions-heading">
        <span className="aura-suggestions-kicker">Bir soru, yeni bir bakış</span>
        <p>{heading}</p>
      </div>
      <div role="group" aria-label="AURA önerileri" className="aura-suggestions-list">
        {items.map((item) => button(item, false))}
      </div>
    </div>
  )
}
