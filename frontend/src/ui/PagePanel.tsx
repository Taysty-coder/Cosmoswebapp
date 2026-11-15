import { useEffect, useRef, type ReactNode } from 'react'
import { useCosmicStore } from '../store/useCosmicStore'

interface PagePanelProps {
  id: string
  title: string
  subtitle?: string
  badge?: string
  children: ReactNode
  onClose?: () => void
  maxWidth?: string
}

export function PagePanel({
  id,
  title,
  subtitle,
  badge,
  children,
  onClose,
  maxWidth,
}: PagePanelProps) {
  const setActiveView = useCosmicStore((state) => state.setActiveView)
  const headingRef = useRef<HTMLHeadingElement>(null)

  const handleClose = () => {
    if (onClose) onClose()
    else setActiveView('home')
  }

  useEffect(() => {
    headingRef.current?.focus()
  }, [])

  return (
    <section
      className="analysis-panel page-panel holo-panel"
      style={maxWidth ? { maxWidth } : undefined}
      aria-labelledby={`${id}-title`}
      onKeyDown={(e) => {
        if (e.key === 'Escape') handleClose()
      }}
    >
      <header className="flex items-center gap-3 border-b border-electric/15 px-4 py-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h2
              ref={headingRef}
              id={`${id}-title`}
              tabIndex={-1}
              className="truncate font-mono text-sm tracking-wider text-cyan uppercase outline-none"
            >
              {title}
            </h2>
            {badge && (
              <span className="rounded border border-cyan/40 bg-cyan/10 px-1.5 py-0.5 font-mono text-[10px] tracking-wider text-cyan">
                {badge}
              </span>
            )}
          </div>
          {subtitle && <p className="mt-0.5 truncate text-[11px] text-metal">{subtitle}</p>}
        </div>

        <button
          type="button"
          onClick={handleClose}
          aria-label="Paneli kapat"
          className="rounded border border-electric/30 px-2 py-1 text-xs text-metal transition-colors hover:border-cyan hover:text-ice"
        >
          Kapat
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
    </section>
  )
}
