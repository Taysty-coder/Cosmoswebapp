import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import { useCosmicStore } from '../store/useCosmicStore'
import { ChatInput } from './ChatInput'
import { ChatMessages } from './ChatMessages'
import { ASTRA_GREETING } from './astra'
import { ChatProgress } from './ChatProgress'
import { SuggestionChips, useSuggestions } from './SuggestionChips'

export type HoloChatMode = 'collapsed' | 'expanded' | 'fullscreen'

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'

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
      className="grid size-7 place-items-center rounded-md text-metal transition-colors hover:bg-ice/10 hover:text-ice"
    >
      <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        {props.children}
      </svg>
    </button>
  )
}

/**
 * ASTRA hologram paneli. Gerçek HTML'dir ve her sayfada erişilebilir.
 *
 * Üç durumu vardır: küçük (collapsed), genişlemiş (expanded), tam ekran
 * (fullscreen). Konumu `.holo-chat[data-mode]` CSS kuralları belirler; geniş
 * ekranda ölçüler ui/layout.ts ile aynıdır ve Dünya bunlara göre yana kayar.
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

  // Tam ekrana (ör. menüden) geçildiğinde odağı mesaj kutusuna taşı.
  useEffect(() => {
    if (mode === 'fullscreen') inputRef.current?.focus()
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

  const lastMessage = messages[messages.length - 1]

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
        data-mode={mode}
        aria-hidden="true"
        onClick={() => mode === 'fullscreen' && setChatFullscreen(false)}
      />

      <section
        ref={panelRef}
        className="holo-chat holo-panel"
        data-mode={mode}
        data-intro-ui
        role={mode === 'fullscreen' ? 'dialog' : 'region'}
        aria-modal={mode === 'fullscreen' ? true : undefined}
        aria-label="ASTRA yapay zekâ asistanı"
        onKeyDown={handleKeyDown}
        onClick={() => mode === 'collapsed' && openChat()}
      >
        <header className="relative flex items-center gap-2.5 border-b border-electric/15 px-4 py-2.5">
          {glow > 0 && <span key={glow} className="suggestion-glow" aria-hidden="true" />}
          <span className="holo-pulse size-2 rounded-full bg-cyan" aria-hidden="true" />
          <h2 className="font-mono text-xs tracking-[0.3em] text-cyan uppercase">ASTRA</h2>
          {isLoading && <span className="font-mono text-[10px] tracking-wider text-cyan">BEKLENİYOR</span>}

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
            <p className="line-clamp-1 min-h-0 flex-1 px-4 py-1 text-sm leading-relaxed text-ice/90">
              {lastMessage ? lastMessage.text : ASTRA_GREETING}
            </p>
            {!isLoading && <SuggestionChips variant="compact" />}
          </>
        ) : (
          <ChatMessages />
        )}

        {isLoading && <ChatProgress />}
        {error && (
          <div role="alert" className="mx-3 mb-2 rounded-lg border border-amber-300/30 bg-amber-300/10 px-3 py-2 text-xs leading-relaxed text-amber-100">
            <span className="mb-1 block font-mono uppercase tracking-wider">ASTRA bağlantı hatası</span>
            {error}
          </div>
        )}
        <ChatInput inputRef={inputRef} onFocus={() => mode === 'collapsed' && openChat()} />
      </section>
    </>
  )
}
