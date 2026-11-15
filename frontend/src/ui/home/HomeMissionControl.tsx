import { useCosmicStore } from '../../store/useCosmicStore'
import { HomeUpcomingEvent } from '../../astronomy/UpcomingEvent'
import type { AstronomyEvent } from '../../astronomy/types'
import type { AstronomyFeedState } from '../../astronomy/useAstronomyFeed'

const actions = [
  { view: 'explore', label: 'Dünya’yı Keşfet', detail: 'İnteraktif 3D Dünya',
    icon: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM12 2c5 5 5 15 0 20-5-5-5-15 0-20ZM2 12h20' },
  { view: 'emissions', label: 'Verileri Karşılaştır', detail: 'İklim ve Çevre Analizi',
    icon: 'M3 18l6-6 4 4 8-8m-5 0h5v5' },
  { view: 'astra', label: 'AURA’ya Sor', detail: 'Yapay Zekâ Asistanı',
    icon: 'M21 11.5a8.5 8.5 0 0 1-8.5 8.5 9 9 0 0 1-3.8-.8L3 21l1.8-5.7A8.5 8.5 0 1 1 21 11.5ZM8 12h.01M12 12h.01M16 12h.01' },
] as const

export function HomeMissionControl({ astronomy, onExploreAstronomy }: {
  astronomy: AstronomyFeedState
  onExploreAstronomy: (event?: AstronomyEvent) => void
}) {
  const sitesStatus = useCosmicStore((state) => state.sitesStatus)
  const count = useCosmicStore((state) => state.sites.length)
  const setActiveView = useCosmicStore((state) => state.setActiveView)
  const ready = sitesStatus === 'ready'
  const failed = sitesStatus === 'error'

  return (
    <section
      aria-labelledby="home-research-title" data-intro-ui
      className="home-mission holo-panel side-strip fixed top-18 left-4 z-20 w-[calc(100vw-2rem)] max-w-md p-3 sm:p-4 lg:top-20 lg:left-6 lg:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-b border-electric/15 pb-2 font-mono text-[10px] tracking-wider uppercase">
        <p role="status" className="flex items-center gap-2 text-ice">
          <span className={`size-2 rounded-full ${ready ? 'bg-emerald-400' : failed ? 'bg-rose-400' : 'bg-amber-400'}`} aria-hidden="true" />
          {ready ? 'Sistem Hazır' : failed ? 'Bağlantı Hatası' : 'Veri setleri yükleniyor…'}
        </p>
        {ready && <span className="text-metal">{count} Bölge Aktif</span>}
      </div>
      <dl className="my-3 grid grid-cols-2 gap-2 text-xs">
        <div className="rounded-md border border-electric/15 bg-[#070b1c]/60 px-2.5 py-2">
          <dt className="font-medium text-cyan">3 Değişken</dt>
          <dd className="mt-0.5 text-[10px] text-metal">Sıcaklık · Yağış · NDVI</dd>
        </div>
        <div className="rounded-md border border-electric/15 bg-[#070b1c]/60 px-2.5 py-2">
          <dt className="font-medium text-cyan">NASA POWER</dt>
          <dd className="mt-0.5 text-[10px] text-metal">MODIS · OWID CO₂</dd>
        </div>
      </dl>
      <h2 id="home-research-title" className="mb-2 text-sm font-semibold text-ice">Hızlı Araştırma Başlat</h2>
      <div className="grid grid-cols-3 gap-2">
        {actions.map(({ view, label, detail, icon }) => (
          <button
            key={view} type="button" onClick={() => setActiveView(view)}
            className="group flex min-w-0 flex-col items-start rounded-lg border border-electric/25 bg-[#0d1b30]/80 p-2 text-left transition-[transform,background-color,border-color,box-shadow] duration-200 ease-out hover:border-cyan/70 hover:bg-[#12243a] hover:shadow-[0_0_14px_#22d3ee20] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan motion-safe:hover:-translate-y-0.5 sm:p-3"
          >
            <svg viewBox="0 0 24 24" className="size-5 text-cyan" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={icon} />
            </svg>
            <span className="mt-2 text-xs leading-tight font-medium text-ice">{label}</span>
            <span className="mt-1 text-[10px] leading-tight text-metal">{detail}</span>
          </button>
        ))}
      </div>
      <HomeUpcomingEvent state={astronomy} onExplore={onExploreAstronomy} />
    </section>
  )
}
