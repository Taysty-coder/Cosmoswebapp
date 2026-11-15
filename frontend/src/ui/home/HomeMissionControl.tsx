import { useState, type FormEvent } from 'react'
import { sendChatMessage } from '../../api/chat'
import { useCosmicStore } from '../../store/useCosmicStore'

const SUGGESTIONS = [
  'Trabzon’daki sıcaklık değişimini incele.',
  'Ankara ve Antalya’yı karşılaştır.',
  'Türkiye’nin CO₂ emisyonlarını göster.',
  'Hangi bölgelerde anlamlı sıcaklık artışı var?',
]

export function HomeMissionControl() {
  const [query, setQuery] = useState('')
  const sitesStatus = useCosmicStore((state) => state.sitesStatus)
  const sites = useCosmicStore((state) => state.sites)
  const setActiveView = useCosmicStore((state) => state.setActiveView)
  const openChat = useCosmicStore((state) => state.openChat)
  const chatLoading = useCosmicStore((state) => state.chat.isLoading)

  const handleAsk = (text: string) => {
    const trimmed = text.trim()
    if (!trimmed || chatLoading) return
    openChat()
    void sendChatMessage(trimmed)
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    handleAsk(query)
    setQuery('')
  }

  const statusLabel =
    sitesStatus === 'ready'
      ? 'Sistem Hazır · 5 Bölge Aktif'
      : sitesStatus === 'loading'
      ? 'Veri Setleri Yükleniyor…'
      : 'Bağlantı Hatası'

  const statusColor =
    sitesStatus === 'ready'
      ? 'bg-emerald-400'
      : sitesStatus === 'loading'
      ? 'bg-amber-400 animate-pulse'
      : 'bg-rose-400'

  return (
    <section
      aria-label="Görev Kontrol Merkezi"
      data-intro-ui
      className="holo-panel side-strip fixed top-18 left-4 z-20 w-[calc(100vw-2rem)] max-w-md p-4 lg:top-20 lg:left-6 lg:p-5"
    >
      {/* 4.1 Görev Durumu */}
      <div className="flex items-center justify-between border-b border-electric/15 pb-3">
        <div className="flex items-center gap-2">
          <span className={`size-2 rounded-full ${statusColor}`} aria-hidden="true" />
          <span className="font-mono text-[11px] tracking-wider text-ice uppercase">
            {statusLabel}
          </span>
        </div>
        <span className="font-mono text-[10px] tracking-wider text-metal">2001–2025</span>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2 py-1 text-center font-mono text-[10px]">
        <div className="rounded border border-electric/15 bg-[#070b1c]/60 p-1.5">
          <span className="block text-cyan">{sites.length || 5} ALAN</span>
          <span className="text-[9px] text-metal">çalışma alanı</span>
        </div>
        <div className="rounded border border-electric/15 bg-[#070b1c]/60 p-1.5">
          <span className="block text-cyan">3 DEĞİŞKEN</span>
          <span className="text-[9px] text-metal">Sıcaklık · Yağış · NDVI</span>
        </div>
        <div className="rounded border border-electric/15 bg-[#070b1c]/60 p-1.5">
          <span className="block text-cyan">NASA POWER</span>
          <span className="text-[9px] text-metal">MODIS · OWID CO₂</span>
        </div>
      </div>

      {/* 4.2 Hızlı Araştırma Eylemleri */}
      <div className="mt-4 space-y-2">
        <h3 className="font-mono text-[10px] tracking-widest text-metal uppercase">
          Hızlı Araştırma Başlat
        </h3>
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => setActiveView('explore')}
            className="flex flex-col items-center justify-center rounded-lg border border-electric/25 bg-[#0D1B30]/70 p-2.5 text-center transition-colors hover:border-cyan hover:bg-[#12243A] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-cyan"
          >
            <svg
              viewBox="0 0 24 24"
              className="size-5 text-cyan"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="10" />
              <path d="M12 2a14.5 14.5 0 0 0 0 20M12 2a14.5 14.5 0 0 1 0 20M2 12h20" />
            </svg>
            <span className="mt-1.5 text-xs font-medium text-ice">Dünya'yı Keşfet</span>
            <span className="text-[9px] text-metal">3D Harita</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveView('data')}
            className="flex flex-col items-center justify-center rounded-lg border border-electric/25 bg-[#0D1B30]/70 p-2.5 text-center transition-colors hover:border-cyan hover:bg-[#12243A] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-cyan"
          >
            <svg
              viewBox="0 0 24 24"
              className="size-5 text-electric"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              aria-hidden="true"
            >
              <path d="M3 3v18h18M18 9l-5 5-4-4-6 6" />
            </svg>
            <span className="mt-1.5 text-xs font-medium text-ice">Karşılaştır</span>
            <span className="text-[9px] text-metal">İklim Analizi</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveView('astra')}
            className="flex flex-col items-center justify-center rounded-lg border border-electric/25 bg-[#0D1B30]/70 p-2.5 text-center transition-colors hover:border-cyan hover:bg-[#12243A] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-cyan"
          >
            <svg
              viewBox="0 0 24 24"
              className="size-5 text-cyan"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              aria-hidden="true"
            >
              <path d="M12 2a4 4 0 0 1 4 4v2a4 4 0 0 1-8 0V6a4 4 0 0 1 4-4zM6 10v1a6 6 0 0 0 12 0v-1M12 19v3M8 22h8" />
            </svg>
            <span className="mt-1.5 text-xs font-medium text-ice">ASTRA'ya Sor</span>
            <span className="text-[9px] text-metal">Yapay Zeka</span>
          </button>
        </div>
      </div>

      {/* 4.3 Yapay Zeka Araştırma Girişi */}
      <div className="mt-4 border-t border-electric/15 pt-3">
        <label
          htmlFor="home-ai-input"
          className="mb-1.5 block font-mono text-[10px] tracking-widest text-metal uppercase"
        >
          Dünya hakkında neyi araştırmak istiyorsun?
        </label>
        <form onSubmit={handleSubmit} className="flex gap-2">
          <input
            id="home-ai-input"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Bir soru yazın veya aşağıdan seçin…"
            className="min-w-0 flex-1 rounded border border-electric/30 bg-[#070b1c]/80 px-3 py-1.5 text-xs text-ice placeholder:text-metal/60 focus:border-cyan focus:outline-none"
          />
          <button
            type="submit"
            disabled={!query.trim() || chatLoading}
            className="rounded border border-cyan/50 bg-cyan/15 px-3 py-1.5 text-xs font-medium text-cyan transition-colors hover:bg-cyan/25 disabled:opacity-40"
          >
            Sor
          </button>
        </form>

        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {SUGGESTIONS.map((text) => (
            <button
              key={text}
              type="button"
              onClick={() => handleAsk(text)}
              className="rounded-full border border-electric/20 bg-[#070b1c]/50 px-2.5 py-1 text-left text-[11px] text-metal transition-colors hover:border-cyan/50 hover:bg-cyan/10 hover:text-ice"
            >
              {text}
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}
