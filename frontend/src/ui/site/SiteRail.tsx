import { useEffect, useRef, type KeyboardEvent } from 'react'
import { useCosmicStore } from '../../store/useCosmicStore'
import { SiteCard } from './SiteCard'
import { AtlasSummary } from './AtlasSummary'
import { chip, chipOff, chipOn, useSiteRailVisible } from './siteUi'
import { ErrorBox } from './states'

interface Props {
  onRetrySites: () => void
  onRetryAnalysis: () => void
}

/**
 * Dünya işaretleri ve bölge düğmeleri aynı seçimi paylaşır.
 */
export function SiteRail({ onRetrySites, onRetryAnalysis }: Props) {
  const visible = useSiteRailVisible()
  const isData = useCosmicStore((state) => state.activeView === 'data')
  const sites = useCosmicStore((state) => state.sites)
  const sitesStatus = useCosmicStore((state) => state.sitesStatus)
  const selectedSiteId = useCosmicStore((state) => state.selectedSiteId)
  const compareSiteId = useCosmicStore((state) => state.compareSiteId)
  const compareMode = useCosmicStore((state) => state.compareMode)
  const selectSite = useCosmicStore((state) => state.selectSite)
  const closePanel = useCosmicStore((state) => state.closeAnalysisPanel)

  const headingRef = useRef<HTMLHeadingElement>(null)
  const wasVisible = useRef(visible)
  // Şerit açılınca odak başlığa taşınır.
  useEffect(() => {
    if (visible && !wasVisible.current) headingRef.current?.focus()
    wasVisible.current = visible
  }, [visible])

  if (!visible) return null

  const handleKeyDown = (event: KeyboardEvent) => {
    if (isData && event.key === 'Escape' && !event.defaultPrevented) closePanel()
  }

  return (
    <section className={`analysis-panel side-strip holo-panel${isData ? '' : ' atlas-rail'}`} aria-labelledby="site-rail-title" data-intro-ui onKeyDown={handleKeyDown}>
      <header className="flex items-center gap-3 border-b border-electric/15 px-4 py-2.5">
        <h2 id="site-rail-title" ref={headingRef} tabIndex={-1} className="font-mono text-xs tracking-[0.3em] text-cyan uppercase outline-none">
          {isData ? 'Bölgesel Analizler' : 'Dünya Atlası'}
        </h2>
        <span className="font-mono text-[10px] text-metal">{sites.length > 0 ? `${sites.length} çalışma alanı` : ''}</span>
        {isData && (
          <button
            type="button" onClick={closePanel} aria-label="Alan panelini kapat" title="Kapat"
            className="ml-auto grid size-7 place-items-center rounded-md text-metal transition-colors hover:bg-ice/10 hover:text-ice"
          >
            <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <path d="M5 5l10 10M15 5L5 15" strokeLinecap="round" />
            </svg>
          </button>
        )}
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        <div
          role="group" aria-label={compareMode && selectedSiteId ? 'Karşılaştırılacak alan (B)' : 'Çalışma alanı'}
          className="site-rail-row -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1"
        >
          {sitesStatus === 'loading' && <span className="text-xs text-metal">Alanlar yükleniyor…</span>}
          {sites.map((site) => {
            const role = site.id === selectedSiteId ? 'A' : site.id === compareSiteId ? 'B' : null
            return (
              <button
                key={site.id} type="button" aria-pressed={role !== null} title={site.description}
                onClick={() => selectSite(site.id)} className={`${chip} shrink-0 whitespace-nowrap ${role ? chipOn : chipOff}`}
              >
                {role && compareMode && <span className="site-badge mr-1.5">{role}</span>}
                {site.name}
              </button>
            )
          })}
        </div>

        {sitesStatus === 'error' ? (
          <div className="mt-3">
            <ErrorBox message="Çalışma alanları yüklenemedi. Backend’in çalıştığını kontrol edin." onRetry={onRetrySites} />
          </div>
        ) : !selectedSiteId ? (
          <p className="mt-3 text-sm text-ice/85">{isData ? 'Analiz için bir çalışma alanı seç.' : 'Dünya’yı döndür, yakınlaştır veya bir çalışma alanı seç.'}</p>
        ) : isData ? (
          <SiteCard onRetryAnalysis={onRetryAnalysis} />
        ) : (
          <AtlasSummary onRetryAnalysis={onRetryAnalysis} />
        )}
      </div>
    </section>
  )
}
