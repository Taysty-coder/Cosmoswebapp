import { useState } from 'react'
import { useCosmicStore } from '../store/useCosmicStore'
import type { ActiveView } from '../store/types'
import { VIEW_LABELS } from './viewLabels'

/** Menü sırası. "assistant" bir sayfa değildir: ASTRA panelini tam ekrana alır. */
const NAV_ITEMS: (ActiveView | 'assistant')[] = [
  'home',
  'explore',
  'data',
  'emissions',
  'discoveries',
  'assistant',
  'about',
]

const itemClass =
  'relative rounded-md px-3 py-2 text-left font-mono text-[11px] tracking-[0.18em] uppercase transition-colors hover:text-ice'

export function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false)
  const activeView = useCosmicStore((state) => state.activeView)
  const isFullscreen = useCosmicStore((state) => state.chat.isFullscreen)
  const setActiveView = useCosmicStore((state) => state.setActiveView)
  const setChatFullscreen = useCosmicStore((state) => state.setChatFullscreen)

  const items = NAV_ITEMS.map((item) => {
    if (item === 'assistant') {
      return (
        <li key={item}>
          <button
            type="button"
            aria-pressed={isFullscreen}
            onClick={() => {
              setChatFullscreen(!isFullscreen)
              setMenuOpen(false)
            }}
            className={`${itemClass} ${isFullscreen ? 'nav-active text-cyan' : 'text-metal'}`}
          >
            ASTRA asistan
          </button>
        </li>
      )
    }
    const isActive = activeView === item
    return (
      <li key={item}>
        <button
          type="button"
          aria-current={isActive ? 'page' : undefined}
          onClick={() => {
            setActiveView(item)
            setMenuOpen(false)
          }}
          className={`${itemClass} ${isActive ? 'nav-active text-ice' : 'text-metal'}`}
        >
          {VIEW_LABELS[item]}
        </button>
      </li>
    )
  })

  return (
    <header className="glass-bar fixed inset-x-0 top-0 z-30" data-intro-ui>
      <div className="flex h-14 items-center gap-6 px-5">
        <div className="flex flex-col leading-tight">
          <h1 className="text-sm font-semibold tracking-[0.28em] text-ice">KOZMİK KOMUTA</h1>
          <p className="hidden text-[10px] tracking-wide text-metal xl:block">
            Dünya’daki değişimi kanıtlarıyla keşfet.
          </p>
        </div>

        <nav aria-label="Ana menü" className="ml-auto hidden lg:block">
          <ul className="flex items-center gap-1">{items}</ul>
        </nav>

        <button
          type="button"
          className="ml-auto grid size-9 place-items-center rounded-md text-metal hover:text-ice lg:hidden"
          aria-label={menuOpen ? 'Menüyü kapat' : 'Menüyü aç'}
          aria-expanded={menuOpen}
          aria-controls="mobile-nav"
          onClick={() => setMenuOpen((open) => !open)}
        >
          <svg viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            {menuOpen ? (
              <path d="M5 5l10 10M15 5L5 15" strokeLinecap="round" />
            ) : (
              <path d="M3 6h14M3 10h14M3 14h14" strokeLinecap="round" />
            )}
          </svg>
        </button>
      </div>

      {menuOpen && (
        <nav id="mobile-nav" aria-label="Ana menü" className="border-t border-electric/15 px-3 py-2 lg:hidden">
          <ul className="flex flex-col">{items}</ul>
        </nav>
      )}
    </header>
  )
}
