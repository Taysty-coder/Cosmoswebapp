import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { VIEW_TO_PATH } from '../hooks/useUrlSync'
import { useCosmicStore } from '../store/useCosmicStore'
import type { ActiveView } from '../store/types'
import { VIEW_LABELS } from './viewLabels'
import './brand.css'

const groups = {
  explore: { label: 'Keşif Merkezi', views: ['explore', 'astronomy'] as const },
  climate: { label: 'İklim Analizleri', views: ['data', 'emissions', 'discoveries'] as const },
}
type Group = keyof typeof groups

const itemClass = 'flex items-center gap-2 rounded-md px-3 py-2.5 text-left text-sm transition-colors hover:bg-cyan/10 hover:text-ice focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan'

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const [openGroup, setOpenGroup] = useState<Group | null>(null)
  const headerRef = useRef<HTMLElement>(null)
  const mobileRef = useRef<HTMLButtonElement>(null)
  const groupRefs = useRef<Partial<Record<Group, HTMLButtonElement | null>>>({})
  const activeView = useCosmicStore((state) => state.activeView)
  const setActiveView = useCosmicStore((state) => state.setActiveView)
  const current = (view: ActiveView) => activeView === view || (view === 'emissions' && activeView === 'future')

  const close = () => {
    setMobileOpen(false)
    setOpenGroup(null)
  }

  useEffect(() => {
    if (!mobileOpen && !openGroup) return
    const onOutside = (event: Event) => {
      if (event.target instanceof Node && !headerRef.current?.contains(event.target)) close()
    }
    window.addEventListener('pointerdown', onOutside)
    window.addEventListener('focusin', onOutside)
    return () => {
      window.removeEventListener('pointerdown', onOutside)
      window.removeEventListener('focusin', onOutside)
    }
  }, [mobileOpen, openGroup])

  const onEscape = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return
    if (openGroup) {
      setOpenGroup(null)
      groupRefs.current[openGroup]?.focus()
    } else if (mobileOpen) {
      close()
      mobileRef.current?.focus()
    }
  }

  const link = (view: ActiveView, label = VIEW_LABELS[view]) => (
    <a
      href={VIEW_TO_PATH[view]}
      aria-current={current(view) ? 'page' : undefined}
      className={`${itemClass} ${current(view) ? 'bg-cyan/10 text-cyan' : view === 'astra' ? 'text-cyan/85' : 'text-metal'}`}
      onClick={(event) => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
        event.preventDefault()
        setActiveView(view)
        close()
      }}
    >
      {label}
    </a>
  )

  const group = (id: Group) => {
    const { label, views } = groups[id]
    const expanded = openGroup === id
    return (
      <li className="relative">
        <button
          ref={(node) => { groupRefs.current[id] = node }}
          type="button" aria-expanded={expanded} aria-controls={`nav-${id}`}
          className={`${itemClass} w-full justify-between ${views.some(current) ? 'text-cyan' : 'text-metal'}`}
          onClick={() => setOpenGroup(expanded ? null : id)}
        >
          {label}
          <svg viewBox="0 0 16 16" className={`size-3 transition-transform ${expanded ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            <path d="m4 6 4 4 4-4" />
          </svg>
        </button>
        <ul
          id={`nav-${id}`} hidden={!expanded}
          className="mb-1 space-y-0.5 rounded-lg border border-electric/15 bg-[#0b1427] p-1.5 lg:absolute lg:top-full lg:left-0 lg:mt-1 lg:min-w-56 lg:shadow-xl"
        >
          {views.map((view) => <li key={view}>{link(view)}</li>)}
        </ul>
      </li>
    )
  }

  return (
    <header ref={headerRef} onKeyDown={onEscape} className="glass-bar fixed inset-x-0 top-0 z-40" data-intro-ui>
      <div className="flex h-14 items-center gap-5 px-4 lg:px-6">
        <a href={VIEW_TO_PATH.home} className="cosmo-brand" aria-label="COSMO ana sayfa"
          onClick={(event) => {
            if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
            event.preventDefault()
            setActiveView('home')
            close()
          }}>
          <img src="/cosmo-mark.svg" alt="" width="40" height="40" className="cosmo-brand__mark" />
          <span className="cosmo-brand__type">
            <span className="cosmo-brand__name">COSMO</span>
            <span className="cosmo-brand__tagline">Dünya’daki değişimi kanıtlarıyla keşfet.</span>
          </span>
        </a>

        <button
          ref={mobileRef} type="button"
          className={`${itemClass} ml-auto text-metal lg:hidden`}
          aria-label={mobileOpen ? 'Menüyü kapat' : 'Menüyü aç'}
          aria-expanded={mobileOpen} aria-controls="main-nav"
          onClick={() => mobileOpen ? close() : setMobileOpen(true)}
        >
          <svg viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <path d={mobileOpen ? 'M5 5l10 10M15 5L5 15' : 'M3 6h14M3 10h14M3 14h14'} strokeLinecap="round" />
          </svg>
        </button>
        <nav
          id="main-nav" aria-label="Ana menü"
          className={`${mobileOpen ? 'block' : 'hidden'} absolute inset-x-0 top-full max-h-[calc(100dvh-3.5rem)] overflow-y-auto border-b border-electric/20 bg-[#081021] p-2 lg:static lg:ml-auto lg:block lg:max-h-none lg:overflow-visible lg:border-0 lg:bg-transparent lg:p-0`}
        >
          <ul className="flex flex-col gap-0.5 lg:flex-row lg:items-center lg:gap-1">
            <li>{link('home')}</li>
            {group('explore')}
            {group('climate')}
            <li>{link('astra')}</li>
            <li>{link('about')}</li>
          </ul>
        </nav>
      </div>
    </header>
  )
}
