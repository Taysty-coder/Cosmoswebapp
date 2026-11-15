import { useMemo, type MouseEvent } from 'react'
import { sendChatMessage } from '../api/chat'
import { useCosmicStore } from '../store/useCosmicStore'
import { buildSuggestions, suggestionHeading, type Suggestion, type SuggestionContext } from './suggestions'

/** Store'daki seçimden öneri bağlamını kurar; seçim değişince öneriler anında yenilenir. */
export function useSuggestions(): { heading: string; items: Suggestion[]; selectionKey: string } {
  const activeView = useCosmicStore((state) => state.activeView)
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
      countries: emissions.countries,
      startYear: emissions.start_year,
      endYear: emissions.end_year,
      scenario: future.scenario,
      projectionYear: future.year,
    }
    return {
      heading: suggestionHeading(context),
      items: buildSuggestions(context),
      // Yalnızca alan ve ülke seçimi: başlıktaki "öneriler yenilendi" parlaması buna bakar.
      selectionKey: [selectedSiteId ?? '', compareSiteId ?? '', emissions.countries.join('+')].join('|'),
    }
  }, [activeView, sites, selectedSiteId, compareSiteId, variable, result, emissions, future])
}

const chipClass =
  'rounded-lg border border-electric/30 bg-electric/[0.06] text-left text-xs text-ice transition-colors ' +
  'hover:border-cyan/60 hover:bg-cyan/10 disabled:cursor-not-allowed disabled:opacity-50'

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
  const button = (suggestion: Suggestion, className: string, marker: boolean) => (
    <button
      key={suggestion.id} type="button" disabled={isLoading} title={suggestion.label}
      aria-label={`ASTRA önerisi: ${suggestion.label}`}
      onClick={(event) => ask(event, suggestion)} className={`${chipClass} ${className}`}
    >
      {marker && <span aria-hidden="true" className="text-cyan">▸</span>}
      <span className="min-w-0 flex-1">{suggestion.label}</span>
    </button>
  )

  if (variant === 'compact') {
    return (
      <div role="group" aria-label="ASTRA önerileri" className="suggestion-row flex gap-1.5 overflow-x-auto px-3 pb-2">
        {items.map((item) => button(item, 'max-w-[15rem] shrink-0 truncate px-2.5 py-1', false))}
      </div>
    )
  }
  return (
    <div className="w-full max-w-[85%] rounded-2xl rounded-bl-sm border border-ice/10 bg-ice/5 px-3.5 py-2.5">
      <p className="mb-2 text-sm text-ice/90">{heading}</p>
      <div role="group" aria-label="ASTRA önerileri" className="flex flex-col gap-1.5">
        {items.map((item) => button(item, 'flex w-full items-start gap-2 px-3 py-1.5', true))}
      </div>
    </div>
  )
}
