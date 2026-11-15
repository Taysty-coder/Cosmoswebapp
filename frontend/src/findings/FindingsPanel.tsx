import { useEffect, useState } from 'react'
import { sendChatMessage } from '../api/chat'
import { useCosmicStore } from '../store/useCosmicStore'
import { PagePanel } from '../ui/PagePanel'
import { fetchFindings, type FindingItem, type FindingsResponse } from './types'

export function FindingsPanel() {
  const [data, setData] = useState<FindingsResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  // Filters
  const [selectedSite, setSelectedSite] = useState<string>('all')
  const [selectedVar, setSelectedVar] = useState<string>('all')
  const [significantOnly, setSignificantOnly] = useState<boolean>(false)
  const [searchQuery, setSearchQuery] = useState<string>('')

  const openChat = useCosmicStore((state) => state.openChat)
  const chatLoading = useCosmicStore((state) => state.chat.isLoading)

  useEffect(() => {
    const controller = new AbortController()

    fetchFindings(controller.signal)
      .then((res) => {
        setData(res)
        setLoading(false)
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setError(err.message ?? 'Bulgular yüklenirken hata oluştu.')
          setLoading(false)
        }
      })

    return () => controller.abort()
  }, [])

  const handleAskAstra = (finding: FindingItem) => {
    if (chatLoading) return
    openChat()
    void sendChatMessage(
      `"${finding.title}" bulgusunu (${finding.summary}) bilimsel bağlamı, istatistiksel güvenilirliği ve NASA veri kaynaklarıyla birlikte ayrıntılı açıkla.`
    )
  }

  // Filtered findings
  const filteredFindings = (data?.findings ?? []).filter((f) => {
    if (selectedSite !== 'all' && f.site !== selectedSite) return false
    if (selectedVar !== 'all') {
      if (selectedVar === 'rate' && f.kind !== 'rate') return false
      if (selectedVar !== 'rate' && !f.variables?.includes(selectedVar)) return false
    }
    if (significantOnly && !f.significant) return false
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase()
      const inTitle = f.title.toLowerCase().includes(q)
      const inSummary = f.summary.toLowerCase().includes(q)
      if (!inTitle && !inSummary) return false
    }
    return true
  })

  return (
    <PagePanel
      id="findings"
      title="Bilimsel Bulgular ve Keşif Laboratuvarı"
      subtitle="NASA POWER & MODIS gözlem serilerinin OLS+HAC+Bonferroni analiz sonuçları"
      badge="2001–2025"
    >
      {/* İstatistik Sayaçları */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-lg border border-electric/20 bg-[#070b1c]/80 p-3 text-center">
          <span className="block font-mono text-xl font-bold text-cyan">
            {data?.total ?? 35}
          </span>
          <span className="font-mono text-[10px] text-metal uppercase">Toplam Bulgu</span>
        </div>
        <div className="rounded-lg border border-electric/20 bg-[#070b1c]/80 p-3 text-center">
          <span className="block font-mono text-xl font-bold text-emerald-400">
            {data?.significant_count ?? 5}
          </span>
          <span className="font-mono text-[10px] text-metal uppercase">Anlamlı Eğilim</span>
        </div>
        <div className="rounded-lg border border-electric/20 bg-[#070b1c]/80 p-3 text-center">
          <span className="block font-mono text-xl font-bold text-ice">
            {data?.sites_count ?? 5}
          </span>
          <span className="font-mono text-[10px] text-metal uppercase">Araştırma Bölgesi</span>
        </div>
        <div className="rounded-lg border border-electric/20 bg-[#070b1c]/80 p-3 text-center">
          <span className="block font-mono text-xl font-bold text-electric">25 Yıl</span>
          <span className="font-mono text-[10px] text-metal uppercase">2001–2025 Kapsamı</span>
        </div>
      </div>

      {/* Filtre ve Arama Barı */}
      <div className="mt-4 space-y-3 rounded-lg border border-electric/15 bg-[#070b1c]/60 p-3">
        <div className="flex flex-wrap items-center gap-3">
          {/* Bölge Filtresi */}
          <label className="grid gap-1 text-[11px] text-metal">
            Bölge
            <select
              value={selectedSite}
              onChange={(e) => setSelectedSite(e.target.value)}
              className="rounded border border-electric/30 bg-[#0B1026] px-2.5 py-1.5 text-xs text-ice"
            >
              <option value="all">Tüm Bölgeler (5)</option>
              <option value="ankara-golbasi">Ankara — Gölbaşı</option>
              <option value="denizli-saraykoy">Denizli — Sarayköy</option>
              <option value="antalya-aksu">Antalya — Aksu</option>
              <option value="trabzon-ic">Trabzon — İç Kesim</option>
              <option value="sanliurfa-harran">Şanlıurfa — Harran</option>
            </select>
          </label>

          {/* Değişken Filtresi */}
          <label className="grid gap-1 text-[11px] text-metal">
            Değişken / Tür
            <select
              value={selectedVar}
              onChange={(e) => setSelectedVar(e.target.value)}
              className="rounded border border-electric/30 bg-[#0B1026] px-2.5 py-1.5 text-xs text-ice"
            >
              <option value="all">Tümü (Eğilimler + Oranlar)</option>
              <option value="T2M">Sıcaklık (T2M)</option>
              <option value="PRECTOTCORR">Yağış (PRECTOTCORR)</option>
              <option value="NDVI">Bitki Örtüsü (NDVI)</option>
              <option value="rate">Aşırı Olay Oranları</option>
            </select>
          </label>

          {/* Anlamlılık Filtresi */}
          <label className="mt-4 flex cursor-pointer items-center gap-2 text-xs text-ice">
            <input
              type="checkbox"
              checked={significantOnly}
              onChange={(e) => setSignificantOnly(e.target.checked)}
              className="rounded border-electric/40 bg-[#0B1026] accent-cyan"
            />
            Yalnızca İstatistiki Anlamlı Olanlar (p &lt; 0.05/15)
          </label>
        </div>

        {/* Arama Input */}
        <div>
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Bulgular arasında ara (ör. kuraklık, Ankara, sıcaklık artışı)…"
            className="w-full rounded border border-electric/30 bg-[#0B1026] px-3 py-1.5 text-xs text-ice placeholder:text-metal/60 focus:border-cyan focus:outline-none"
          />
        </div>
      </div>

      {/* Bulgular Listesi */}
      <div className="mt-4 space-y-3">
        {loading ? (
          <p role="status" className="py-8 text-center text-xs text-metal">
            Bilimsel bulgular yükleniyor ve istatistiksel testler doğrulanıyor…
          </p>
        ) : error ? (
          <div role="alert" className="rounded-lg border border-amber-300/30 bg-amber-300/10 p-4 text-xs text-amber-100">
            {error}
          </div>
        ) : filteredFindings.length === 0 ? (
          <p className="py-8 text-center text-xs text-metal">
            Seçilen filtrelere uygun bulgu bulunamadı. Filtreleri genişletmeyi deneyin.
          </p>
        ) : (
          filteredFindings.map((finding) => {
            const isSignificant = finding.significant
            const isIncreasing = finding.direction === 'increasing'
            const isDecreasing = finding.direction === 'decreasing'

            return (
              <article
                key={finding.id}
                className="rounded-lg border border-electric/15 bg-[#070b1c]/80 p-3.5 transition-colors hover:border-cyan/40"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[10px] tracking-wider text-cyan uppercase">
                        {finding.kind === 'trend' ? 'Eğilim Analizi' : 'Aşırı Olay Oranı'}
                      </span>
                      {isSignificant && (
                        <span className="rounded border border-emerald-400/40 bg-emerald-400/10 px-1.5 py-0.2 font-mono text-[10px] text-emerald-300">
                          İstatistiki Anlamlı (p &lt; 0.05)
                        </span>
                      )}
                      {isIncreasing && (
                        <span className="rounded border border-amber-400/40 bg-amber-400/10 px-1.5 py-0.2 font-mono text-[10px] text-amber-300">
                          ▲ Artış Yönlü
                        </span>
                      )}
                      {isDecreasing && (
                        <span className="rounded border border-blue-400/40 bg-blue-400/10 px-1.5 py-0.2 font-mono text-[10px] text-blue-300">
                          ▼ Azalış Yönlü
                        </span>
                      )}
                    </div>
                    <h3 className="mt-1 font-medium text-sm text-ice">{finding.title}</h3>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleAskAstra(finding)}
                    disabled={chatLoading}
                    className="rounded border border-cyan/40 bg-cyan/10 px-2.5 py-1 text-xs text-cyan transition-colors hover:bg-cyan/20 disabled:opacity-40"
                  >
                    ASTRA'ya Açıklat
                  </button>
                </div>

                <p className="mt-2 text-xs leading-relaxed text-ice/90">{finding.summary}</p>
              </article>
            )
          })
        )}
      </div>
    </PagePanel>
  )
}
