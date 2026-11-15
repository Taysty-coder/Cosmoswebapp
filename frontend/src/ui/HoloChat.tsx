import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent } from 'react'
import { DOCK_EASE_CSS, DOCK_SECONDS, presence, useAstraPresence, type AstraPhase } from '../scene/astraPresence'
import { useCosmicStore } from '../store/useCosmicStore'
import { ChatInput } from './ChatInput'
import { ChatMessages } from './ChatMessages'
import { ASTRA_GREETING_SHORT } from './astra'
import { ChatProgress } from './ChatProgress'
import { SuggestionChips, useSuggestions } from './SuggestionChips'

export type HoloChatMode = 'collapsed' | 'expanded' | 'fullscreen'

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

function IconButton(props: {
  label: string
  onClick: (event: MouseEvent) => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={props.label}
      title={props.label}
      onClick={props.onClick}
      className="grid size-10 shrink-0 place-items-center rounded-lg text-metal transition-colors hover:bg-ice/10 hover:text-ice active:bg-ice/15"
    >
      <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        {props.children}
      </svg>
    </button>
  )
}

/** Panelin geçiş süresi ve eğrisi astronotunkiyle aynıdır (scene/astraPresence.ts). */
const MOTION_STYLE = { '--astra-dock': `${DOCK_SECONDS}s`, '--astra-ease': DOCK_EASE_CSS } as CSSProperties

/** Başlıktaki durum yazısı: yalnızca gerçek istek durumları gösterilir. */
const PHASE_LABEL: Partial<Record<AstraPhase, string>> = { thinking: 'Düşünüyor', responding: 'Yanıtlıyor' }

/**
 * ASTRA hologram paneli. Gerçek HTML'dir ve her sayfada erişilebilir.
 *
 * Üç durumu vardır: küçük (collapsed), genişlemiş (expanded), tam ekran
 * (fullscreen). Konumu `.holo-chat[data-mode]` CSS kuralları belirler; geniş
 * ekranda ölçüler ui/layout.ts ile aynıdır ve Dünya bunlara göre yana kayar.
 *
 * Astronot panelle birlikte hareket eder: küçükken kartın üstünde süzülür, panel
 * açılınca sağ üst kenarına yerleşir (scene/AstronautRig.tsx). Panel bunun için
 * kendini `presence.panel` olarak kaydeder; evre `data-phase` niteliğine yazılır.
 */
export function HoloChat() {
  const isOpen = useCosmicStore((state) => state.chat.isOpen)
  const isFullscreen = useCosmicStore((state) => state.chat.isFullscreen)
  const messages = useCosmicStore((state) => state.chat.messages)
  const error = useCosmicStore((state) => state.chat.error)
  const isLoading = useCosmicStore((state) => state.chat.isLoading)
  const openChat = useCosmicStore((state) => state.openChat)
  const closeChat = useCosmicStore((state) => state.closeChat)
  const setChatFullscreen = useCosmicStore((state) => state.setChatFullscreen)

  const mode: HoloChatMode = isFullscreen ? 'fullscreen' : isOpen ? 'expanded' : 'collapsed'
  const panelRef = useRef<HTMLElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const returnFocus = useRef<HTMLElement | null>(null)
  const phase = useAstraPresence(panelRef)

  useEffect(() => {
    presence.panel = panelRef.current
    return () => {
      presence.panel = null
    }
  }, [])

  // Diyalog kapanınca odağı onu açan kontrole geri ver. Girişe geri odaklanmak
  // küçük kartı yeniden açabileceğinden daraltma düğmesini tercih et.
  useEffect(() => {
    if (mode !== 'fullscreen') return
    returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const background: { element: HTMLElement; inert: boolean }[] = []
    let branch: HTMLElement | null = panelRef.current
    while (branch?.parentElement && branch.parentElement !== document.body) {
      for (const sibling of branch.parentElement.children) {
        if (sibling instanceof HTMLElement && sibling !== branch && !sibling.classList.contains('holo-scrim')) {
          background.push({ element: sibling, inert: sibling.inert })
          sibling.setAttribute('inert', '')
        }
      }
      branch = branch.parentElement
    }
    inputRef.current?.focus({ preventScroll: true })
    return () => {
      background.forEach(({ element, inert }) => { element.toggleAttribute('inert', inert) })
      const previous = returnFocus.current
      if (previous?.isConnected && previous.id !== 'astra-input') previous.focus({ preventScroll: true })
      else panelRef.current?.querySelector<HTMLButtonElement>('header button:last-child')?.focus({ preventScroll: true })
    }
  }, [mode])

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && mode !== 'collapsed') {
      event.stopPropagation()
      // Bir kademe küçült: tam ekran → genişlemiş → küçük.
      if (mode === 'fullscreen') setChatFullscreen(false)
      else closeChat()
      return
    }

    // Tam ekran bir diyalogdur: Tab odağı panelin içinde tutar.
    if (event.key === 'Tab' && mode === 'fullscreen' && panelRef.current) {
      const items = [...panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)]
        .filter((item) => item.getClientRects().length > 0 && item.tabIndex >= 0)
      if (items.length === 0) return
      const first = items[0]
      const last = items[items.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
  }

  // Küçük kartta son dolu mesaj görünür (yanıt beklenirken boş yanıt yerine soru).
  const lastMessage = messages.findLast((message) => message.text)

  // Alan ya da ülke seçimi değişince öneriler yenilenir; başlık bir kez yumuşakça parlar.
  const { selectionKey } = useSuggestions()
  const previousSelection = useRef(selectionKey)
  const [glow, setGlow] = useState(0)
  useEffect(() => {
    if (previousSelection.current === selectionKey) return
    previousSelection.current = selectionKey
    setGlow((count) => count + 1)
  }, [selectionKey])

  return (
    <>
      {/* Panel genişleyince arka plan efektlerini hafifçe kısar. */}
      <div
        className="holo-scrim"
        style={MOTION_STYLE}
        data-mode={mode}
        aria-hidden="true"
        onClick={() => mode === 'fullscreen' && setChatFullscreen(false)}
      />

      <section
        ref={panelRef}
        className="holo-chat holo-panel"
        data-mode={mode}
        data-phase={phase}
        data-intro-ui
        style={MOTION_STYLE}
        role={mode === 'fullscreen' ? 'dialog' : 'region'}
        aria-modal={mode === 'fullscreen' ? true : undefined}
        aria-label="AURA yapay zekâ asistanı"
        onKeyDown={handleKeyDown}
        onClick={() => mode === 'collapsed' && openChat()}
      >
        {/* Küçük astronotun yükseldiği kenar: kask ışığı başlığın üst çizgisine vurur. */}
        <span className="astra-perch" aria-hidden="true" />
        <header className="relative flex shrink-0 items-center gap-2.5 border-b border-electric/15 py-2 pr-2.5 pl-4">
          {glow > 0 && <span key={glow} className="suggestion-glow" aria-hidden="true" />}
          <span className="holo-pulse size-2 rounded-full bg-cyan" aria-hidden="true" />
          <h2 className="font-mono text-xs tracking-[0.3em] text-cyan uppercase">AURA AI</h2>
          {error && !isLoading
            ? <span className="font-mono text-[10px] tracking-wider text-amber-200 uppercase">Bağlantı sorunu</span>
            : PHASE_LABEL[phase] && (
              <span className="flex items-center gap-1.5 font-mono text-[10px] tracking-wider text-ice/80 uppercase">
                {PHASE_LABEL[phase]}
                <span className="holo-dots" aria-hidden="true"><span /><span /><span /></span>
              </span>
            )}

          <div className="ml-auto flex items-center gap-0.5">
            {mode !== 'collapsed' && (
              <IconButton
                label={mode === 'fullscreen' ? 'Tam ekrandan çık' : 'Tam ekran'}
                onClick={() => setChatFullscreen(mode !== 'fullscreen')}
              >
                {mode === 'fullscreen' ? (
                  <path d="M8 3v5H3M12 3v5h5M8 17v-5H3M12 17v-5h5" strokeLinecap="round" strokeLinejoin="round" />
                ) : (
                  <path d="M3 8V3h5M17 8V3h-5M3 12v5h5M17 12v5h-5" strokeLinecap="round" strokeLinejoin="round" />
                )}
              </IconButton>
            )}
            <IconButton
              label={mode === 'collapsed' ? 'Sohbeti genişlet' : 'Sohbeti küçült'}
              onClick={(event) => {
                event.stopPropagation()
                if (mode === 'collapsed') openChat()
                else closeChat()
              }}
            >
              {mode === 'collapsed' ? (
                <path d="M5 12l5-5 5 5" strokeLinecap="round" strokeLinejoin="round" />
              ) : (
                <path d="M5 8l5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
              )}
            </IconButton>
          </div>
        </header>

        {mode === 'collapsed' ? (
          <>
            <p className="line-clamp-2 min-h-0 flex-1 px-4 pt-2.5 text-sm leading-snug text-ice/90">
              {lastMessage?.text || ASTRA_GREETING_SHORT}
            </p>
            {!isLoading && <SuggestionChips variant="compact" />}
          </>
        ) : (
          <ChatMessages />
        )}

        {isLoading && <ChatProgress />}
        {error && (
          <div role="alert" className="mx-3 mb-2 max-h-24 shrink-0 overflow-y-auto break-words rounded-lg border border-amber-300/30 bg-amber-300/10 px-3 py-2 text-xs leading-relaxed text-amber-100">
            <span className="mb-1 block font-mono uppercase tracking-wider">AURA bağlantı hatası</span>
            {error}
          </div>
        )}
        <ChatInput inputRef={inputRef} onFocus={() => mode === 'collapsed' && openChat()} />
      </section>
    </>
  )
}
