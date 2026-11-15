import { useState } from 'react'
import { sendChatMessage } from '../../api/chat'
import { VARIABLE_SHORT_LABELS, type VariableId } from '../../analysis/types'
import { useCosmicStore } from '../../store/useCosmicStore'

const FALLBACK_SITES = [
  { id: 'ankara_golbasi', name: 'Ankara — Gölbaşı', latitude: 39.78, longitude: 32.81, description: 'İç Anadolu bozkır ve göl ekosistemi.' },
  { id: 'denizli_saraykoy', name: 'Denizli — Sarayköy', latitude: 37.92, longitude: 28.93, description: 'Büyük Menderes grabeni, tarım ve jeotermal alan.' },
  { id: 'antalya_aksu', name: 'Antalya — Aksu', latitude: 36.95, longitude: 30.85, description: 'Akdeniz kıyı ovası, yoğun tarım ve turizm baskısı.' },
  { id: 'trabzon_surmene', name: 'Trabzon — Sürmene', latitude: 40.91, longitude: 40.12, description: 'Doğu Karadeniz dağlık kıyı ve orman kuşağı.' },
  { id: 'sanliurfa_harran', name: 'Şanlıurfa — Harran', latitude: 36.86, longitude: 39.02, description: 'Güneydoğu Anadolu kurak tarım ovası.' },
]

const VARIABLES: VariableId[] = ['T2M', 'PRECTOTCORR', 'NDVI']

export function ExplorePanel() {
  const storeSites = useCosmicStore((state) => state.sites)
  const sites = storeSites.length > 0 ? storeSites : FALLBACK_SITES
  const selectedSiteId = useCosmicStore((state) => state.selectedSiteId)
  const compareSiteId = useCosmicStore((state) => state.compareSiteId)
  const activeVariable = useCosmicStore((state) => state.variable)
  const setVariable = useCosmicStore((state) => state.setVariable)
  const selectSite = useCosmicStore((state) => state.selectSite)
  const showAnalysis = useCosmicStore((state) => state.showAnalysis)
  const openChat = useCosmicStore((state) => state.openChat)
  const setActiveView = useCosmicStore((state) => state.setActiveView)

  // Temporal exploration state
  const [exploreYear, setExploreYear] = useState<number>(2025)

  // Default to first site if none selected
  const activeSiteId = selectedSiteId || sites[0]?.id || 'ankara_golbasi'
  const currentSite = sites.find((s) => s.id === activeSiteId) || sites[0]

  const handleOpenDetailedAnalysis = () => {
    showAnalysis(currentSite.id, compareSiteId, activeVariable)
    setActiveView('data')
  }

  const handleAskAstra = () => {
    openChat()
    void sendChatMessage(
      `${currentSite.name} bölgesinin 2001–2025 dönemi ${VARIABLE_SHORT_LABELS[activeVariable]} gözlemlerini ve istatistiksel eğilimini açıkla.`
    )
  }

  const formatCoord = (lat: number, lon: number) => {
    const latDir = lat >= 0 ? 'K' : 'G'
    const lonDir = lon >= 0 ? 'D' : 'B'
    return `${Math.abs(lat).toFixed(2)}° ${latDir}, ${Math.abs(lon).toFixed(2)}° ${lonDir}`
  }

  return (
    <section
      aria-label="Dünya'yı Keşfet Kontrol Paneli"
      data-intro-ui
      className="holo-panel fixed top-18 left-4 z-20 w-[calc(100vw-2rem)] max-w-lg p-4 lg:top-20 lg:left-6 lg:p-5"
    >
      {/* 5.1 Coğrafi Seçim */}
      <div className="border-b border-electric/15 pb-3">
        <div className="flex items-center justify-between">
          <span className="font-mono text-xs tracking-[0.25em] text-cyan uppercase">
            Dünya'yı Keşfet
          </span>
          <span className="font-mono text-[10px] text-metal">5 İstasyon</span>
        </div>
        <p className="mt-1 text-xs text-metal">
          Bir araştırma alanını seçin; Dünya modeli otomatik olarak konuma yönelecektir.
        </p>

        {/* Alan Listesi */}
        <div className="mt-3 flex flex-wrap gap-1.5" role="tablist" aria-label="Araştırma alanları">
          {sites.map((site) => {
            const isSelected = site.id === activeSiteId
            return (
              <button
                key={site.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => selectSite(site.id)}
                className={`rounded border px-2.5 py-1 text-left font-mono text-[11px] transition-colors ${
                  isSelected
                    ? 'border-cyan bg-cyan/15 text-ice shadow-[0_0_12px_rgba(34,211,238,0.25)]'
                    : 'border-electric/25 bg-[#070b1c]/60 text-metal hover:border-cyan/50 hover:text-ice'
                }`}
              >
                {site.name}
              </button>
            )
          })}
        </div>
      </div>

      {/* 5.2 Seçili Alan Bilgileri */}
      {currentSite && (
        <div className="mt-3 rounded-lg border border-electric/15 bg-[#070b1c]/70 p-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="font-medium text-sm text-ice">{currentSite.name}</h3>
              <p className="font-mono text-[11px] text-cyan">
                {formatCoord(currentSite.latitude, currentSite.longitude)}
              </p>
            </div>
            <span className="rounded border border-electric/30 bg-[#0D1B30] px-2 py-0.5 font-mono text-[10px] text-metal">
              2001–2025 (25 Yıl)
            </span>
          </div>

          <p className="mt-2 text-xs leading-relaxed text-metal">{currentSite.description}</p>

          <div className="mt-3 grid grid-cols-2 gap-2 border-t border-electric/10 pt-2 text-[11px]">
            <div>
              <span className="block font-mono text-[9px] text-metal uppercase">Veri Kaynağı</span>
              <span className="text-ice">NASA POWER / MODIS</span>
            </div>
            <div>
              <span className="block font-mono text-[9px] text-metal uppercase">Uzamsal Çözünürlük</span>
              <span className="text-ice">0.5° × 0.5° / 250m Piksel</span>
            </div>
          </div>
        </div>
      )}

      {/* 5.3 Çevresel Değişken Seçici */}
      <div className="mt-3">
        <label className="block font-mono text-[10px] tracking-wider text-metal uppercase">
          Çevresel Değişken
        </label>
        <div className="mt-1.5 grid grid-cols-3 gap-2">
          {VARIABLES.map((v) => {
            const isActive = activeVariable === v
            return (
              <button
                key={v}
                type="button"
                onClick={() => setVariable(v)}
                className={`rounded border px-2 py-1.5 text-center font-mono text-[11px] transition-colors ${
                  isActive
                    ? 'border-cyan bg-cyan/20 text-cyan'
                    : 'border-electric/25 bg-[#0D1B30]/50 text-metal hover:text-ice'
                }`}
              >
                {VARIABLE_SHORT_LABELS[v]}
              </button>
            )
          })}
        </div>
      </div>

      {/* 5.4 Zamansal Keşif (Timeline Slider) */}
      <div className="mt-3 border-t border-electric/15 pt-3">
        <div className="flex items-center justify-between">
          <label
            htmlFor="explore-year-slider"
            className="font-mono text-[10px] tracking-wider text-metal uppercase"
          >
            İncelenen Yıl: <span className="font-semibold text-cyan">{exploreYear}</span>
          </label>
          <button
            type="button"
            onClick={() => setExploreYear(2025)}
            className="font-mono text-[10px] text-metal underline hover:text-cyan"
          >
            Son Yıl (2025)
          </button>
        </div>

        <input
          id="explore-year-slider"
          type="range"
          min={2001}
          max={2025}
          value={exploreYear}
          onChange={(e) => setExploreYear(Number(e.target.value))}
          className="mt-2 h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-electric/20 accent-cyan"
        />

        <div className="flex justify-between font-mono text-[10px] text-metal">
          <span>2001</span>
          <span>2010</span>
          <span>2020</span>
          <span>2025</span>
        </div>
      </div>

      {/* Aksiyon Butonları */}
      <div className="mt-4 flex gap-2">
        <button
          type="button"
          onClick={handleOpenDetailedAnalysis}
          className="flex-1 rounded-lg border border-cyan/50 bg-cyan/15 px-3 py-2 text-center text-xs font-medium text-cyan transition-colors hover:bg-cyan/25"
        >
          Detaylı Alan Analizi →
        </button>
        <button
          type="button"
          onClick={handleAskAstra}
          className="rounded-lg border border-electric/30 bg-[#0D1B30] px-3 py-2 text-center text-xs font-medium text-metal transition-colors hover:border-cyan hover:text-ice"
        >
          ASTRA ile İncele
        </button>
      </div>
    </section>
  )
}
