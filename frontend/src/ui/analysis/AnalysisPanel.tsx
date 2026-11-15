import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { sendChatMessage } from '../../api/chat'
import { anomalyDomain } from '../../analysis/chartDomain'
import { VARIABLE_IDS, VARIABLE_SHORT_LABELS } from '../../analysis/types'
import { useCosmicStore } from '../../store/useCosmicStore'
import { ChartCard, ComparisonTable, Fingerprint } from './parts'

const chip =
  'rounded-md border px-2.5 py-1 text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-50'
const chipOff = 'border-ice/15 text-ice/85 hover:border-electric/50 hover:text-ice'
const chipOn = 'border-cyan/70 bg-cyan/10 text-ice'

function Loading({ label }: { label: string }) {
  return (
    <p role="status" className="flex items-center gap-2 py-6 text-xs text-metal">
      <span className="astra-loading-orbit" aria-hidden="true"><span /></span>
      {label}
    </p>
  )
}

function ErrorBox({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="rounded-lg border border-amber-300/30 bg-amber-300/10 px-3 py-2.5 text-xs leading-relaxed text-amber-100">
      <span className="mb-1 block font-mono tracking-wider uppercase">⚠ Bağlantı hatası</span>
      {message}
      <button type="button" onClick={onRetry} className="mt-2 block rounded-md border border-amber-200/40 px-2.5 py-1 hover:bg-amber-200/10">
        Tekrar dene
      </button>
    </div>
  )
}

interface Props {
  onRetrySites: () => void
  onRetryAnalysis: () => void
}

/**
 * Analiz paneli (cam, hologram dili): alan ve değişken seçimi, sapma grafiği,
 * eğilim ve parmak izi; iki alan seçiliyse yan yana karşılaştırma.
 * Durum ortak store'dadır; 3D sahne ve ASTRA aynı seçimi okur.
 */
export function AnalysisPanel({ onRetrySites, onRetryAnalysis }: Props) {
  const open = useCosmicStore((state) => state.analysisPanelOpen)
  const emissionsOpen = useCosmicStore((state) => state.activeView === 'emissions')
  const sites = useCosmicStore((state) => state.sites)
  const sitesStatus = useCosmicStore((state) => state.sitesStatus)
  const selectedSiteId = useCosmicStore((state) => state.selectedSiteId)
  const compareSiteId = useCosmicStore((state) => state.compareSiteId)
  const compareMode = useCosmicStore((state) => state.compareMode)
  const variable = useCosmicStore((state) => state.variable)
  const analysis = useCosmicStore((state) => state.analysis)
  const selectSite = useCosmicStore((state) => state.selectSite)
  const setCompareMode = useCosmicStore((state) => state.setCompareMode)
  const setVariable = useCosmicStore((state) => state.setVariable)
  const openPanel = useCosmicStore((state) => state.openAnalysisPanel)
  const closePanel = useCosmicStore((state) => state.closeAnalysisPanel)
  const openChat = useCosmicStore((state) => state.openChat)
  const chatLoading = useCosmicStore((state) => state.chat.isLoading)

  const [periodFocus, setPeriodFocus] = useState<'all' | '2001-2010' | '2011-2020' | '2021-2025'>('all')

  const headingRef = useRef<HTMLHeadingElement>(null)
  const launcherRef = useRef<HTMLButtonElement>(null)
  const wasOpen = useRef(open)
  // Panel açılınca odak başlığa, kapanınca açan düğmeye döner.
  useEffect(() => {
    if (open && !wasOpen.current) headingRef.current?.focus()
    if (!open && wasOpen.current) launcherRef.current?.focus()
    wasOpen.current = open
  }, [open])

  if (emissionsOpen) return null
  if (!open) {
    return (
      <button
        ref={launcherRef} type="button" data-intro-ui onClick={openPanel}
        className="holo-panel analysis-launcher px-3.5 py-2 text-left text-xs text-ice hover:border-cyan/60"
      >
        <span className="block font-mono text-[10px] tracking-[0.22em] text-cyan uppercase">Alan analizi</span>
        Çalışma alanlarını aç
      </button>
    )
  }

  const { result, comparison } = analysis
  const comparing = Boolean(compareSiteId && comparison)
  const shown = result ? [result, ...(comparing && comparison ? [comparison.b] : [])] : []
  const domain = anomalyDomain(shown.map((item) => item.variables[variable]))
  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && !event.defaultPrevented) closePanel()
  }

  const handleAskAstra = () => {
    if (!result) return
    openChat()
    const question = comparing && comparison
      ? `${result.site.name} ile ${comparison.b.site.name} alanlarının ${VARIABLE_SHORT_LABELS[variable]} verilerini, eğilim katsayılarını ve güven aralıklarını bilimsel bulgulara dayanarak karşılaştır.`
      : `${result.site.name} alanının ${VARIABLE_SHORT_LABELS[variable]} verilerini, eğilim katsayısını ve güven aralığını bilimsel bulgulara dayanarak açıkla.`
    void sendChatMessage(question)
  }

  return (
    <section className="analysis-panel holo-panel" aria-labelledby="analysis-title" onKeyDown={handleKeyDown}>
      <header className="flex items-center gap-3 border-b border-electric/15 px-4 py-2.5">
        <h2 id="analysis-title" ref={headingRef} tabIndex={-1} className="font-mono text-xs tracking-[0.3em] text-cyan uppercase outline-none">
          Alan analizi
        </h2>
        {result && (
          <p className="hidden text-[11px] text-metal sm:block">
            {variable === 'NDVI' && result.variables.NDVI.observations
              ? `NDVI ${result.variables.NDVI.observations.period.start_year}–${result.variables.NDVI.observations.period.end_year} · Aylık değerler`
              : `Dönem ${result.period.start_year}–${result.period.end_year} · Referans ${result.reference.start_year}–${result.reference.end_year}`}
          </p>
        )}
        <button
          type="button" onClick={closePanel} aria-label="Analiz panelini kapat" title="Kapat"
          className="ml-auto grid size-7 place-items-center rounded-md text-metal transition-colors hover:bg-ice/10 hover:text-ice"
        >
          <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <path d="M5 5l10 10M15 5L5 15" strokeLinecap="round" />
          </svg>
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {/* Filtreler tek satırda, grafiklerin üstünde. */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <div role="group" aria-label={compareMode && selectedSiteId ? 'Karşılaştırılacak alan (B)' : 'Çalışma alanı'} className="flex flex-wrap items-center gap-1.5">
            {sitesStatus === 'loading' && <span className="text-xs text-metal">Alanlar yükleniyor…</span>}
            {sites.map((site) => {
              const role = site.id === selectedSiteId ? 'A' : site.id === compareSiteId ? 'B' : null
              return (
                <button
                  key={site.id} type="button" aria-pressed={role !== null} title={site.description}
                  onClick={() => selectSite(site.id)} className={`${chip} ${role ? chipOn : chipOff}`}
                >
                  {role && <span className="site-badge mr-1.5">{role}</span>}
                  {site.name}
                </button>
              )
            })}
          </div>
          <div role="group" aria-label="Değişken" className="flex flex-wrap items-center gap-1.5">
            {VARIABLE_IDS.map((id) => (
              <button key={id} type="button" aria-pressed={variable === id} onClick={() => setVariable(id)} className={`${chip} ${variable === id ? chipOn : chipOff}`}>
                {VARIABLE_SHORT_LABELS[id]}
              </button>
            ))}
          </div>
          <button
            type="button" aria-pressed={compareMode} disabled={!selectedSiteId}
            onClick={() => setCompareMode(!compareMode)} className={`${chip} ${compareMode ? chipOn : chipOff}`}
          >
            {compareMode ? 'Karşılaştırmayı kapat' : 'İkinci alanla karşılaştır'}
          </button>
        </div>

        {/* Dönem Odaklama Barı */}
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-electric/10 pt-2 text-[11px]">
          <span className="font-mono text-[10px] tracking-wider text-metal uppercase">Dönem Odaklama:</span>
          {(['all', '2001-2010', '2011-2020', '2021-2025'] as const).map((periodKey) => {
            const label =
              periodKey === 'all'
                ? 'Tüm Seri (2001–2025)'
                : periodKey === '2001-2010'
                ? '2001–2010'
                : periodKey === '2011-2020'
                ? '2011–2020'
                : '2021–2025'
            const isSelected = periodFocus === periodKey
            return (
              <button
                key={periodKey}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setPeriodFocus(periodKey)}
                className={`rounded px-2 py-0.5 font-mono text-[10px] transition-colors ${
                  isSelected
                    ? 'border border-cyan bg-cyan/20 text-cyan'
                    : 'border border-electric/20 bg-[#070b1c]/50 text-metal hover:text-ice'
                }`}
              >
                {label}
              </button>
            )
          })}
          <span className="ml-auto font-mono text-[10px] text-metal/80">
            🔒 Sabit OLS analizi: 2001–2025
          </span>
        </div>

        {compareMode && selectedSiteId && !compareSiteId && (
          <p role="status" className="mt-2 text-xs text-cyan">İkinci alanı (B) listeden ya da Dünya üzerindeki işaretlerden seç.</p>
        )}

        <div className="mt-3">
          {sitesStatus === 'error' ? (
            <ErrorBox message="Çalışma alanları yüklenemedi. Backend’in çalıştığını kontrol edin." onRetry={onRetrySites} />
          ) : !selectedSiteId ? (
            <p className="py-4 text-sm leading-relaxed text-ice/85">
              Bir çalışma alanı seç: yukarıdaki listeden ya da Dünya üzerindeki işaretlerden. Kamera alana gider;
              sıcaklık, yağış ve bitki örtüsünün referans döneme göre sapması ve uzun dönem eğilimi burada görünür.
            </p>
          ) : analysis.status === 'error' ? (
            <ErrorBox message={analysis.error ?? 'Analiz yüklenemedi.'} onRetry={onRetryAnalysis} />
          ) : analysis.status !== 'ready' || !result ? (
            <Loading label="Analiz yükleniyor…" />
          ) : (
            <>
              <div className={comparing ? 'grid gap-5 lg:grid-cols-2' : 'grid gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]'}>
                <ChartCard analysis={result} variable={variable} domain={domain} badge={comparing ? 'A' : undefined} />
                {comparing && comparison
                  ? <ChartCard analysis={comparison.b} variable={variable} domain={domain} badge="B" />
                  : <Fingerprint analysis={result} />}
              </div>
              {comparing && comparison && (
                <>
                  <p className="mt-2 text-[11px] text-metal">İki grafik aynı yatay ve dikey eksenleri kullanır.</p>
                  <div className="mt-4"><ComparisonTable comparison={comparison} /></div>
                </>
              )}

              {/* ASTRA Etkileşim Butonu */}
              <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-cyan/20 bg-cyan/[0.05] p-3">
                <button
                  type="button"
                  disabled={chatLoading}
                  onClick={handleAskAstra}
                  className="rounded-lg border border-cyan/50 bg-cyan/15 px-3.5 py-2 text-xs font-medium text-cyan transition-colors hover:bg-cyan/25 disabled:opacity-40"
                >
                  {comparing ? 'ASTRA ile Bu İki Alanı Karşılaştır' : 'ASTRA ile Bu Alanı Yorumla'}
                </button>
                <span className="text-[11px] text-metal">
                  Seçili alan(lar) ve {VARIABLE_SHORT_LABELS[variable]} bulguları yapay zekaya aktarılır.
                </span>
              </div>

              <details className="mt-4 text-xs text-ice/85">
                <summary className="cursor-pointer text-cyan">Değişken ilişkileri · betimleyici analiz</summary>
                <p className="my-2">Yalnızca ortak geçerli aylarda takvim ayı etkisi ve doğrusal eğilim çıkarılır. Katsayı nedensellik veya istatistiksel anlamlılık göstermez.</p>
                {(result.relationships ?? []).map((r) => (
                  <p key={r.id} className="my-2">
                    {r.variables.map((v) => VARIABLE_SHORT_LABELS[v]).join(' ↔ ')}: {' '}
                    {r.status === 'ok' && r.coefficient !== undefined
                      ? `r = ${r.coefficient.toLocaleString('tr-TR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} · ${r.n_months} ortak ay`
                      : r.message ?? 'Veri yetersiz.'}
                    <span className="block text-metal">{r.spatial_support}</span>
                    {r.period && <span className="block text-metal">Dönem: {r.period.start} – {r.period.end}</span>}
                    {r.sources && <span className="block text-metal">Kaynak: {r.sources.join(' · ')}</span>}
                  </p>
                ))}
                <p>Bu katsayılara p-değeri veya güven aralığı hesaplanmadı; seri bağımlılığından arındırılmış çıkarım olarak yorumlanmamalı.</p>
              </details>

              {/* Bilimsel Metodoloji & Güvenilirlik Detayı */}
              <details className="mt-3 rounded-lg border border-electric/15 bg-[#070b1c]/40 p-3 text-xs text-ice/85">
                <summary className="cursor-pointer font-mono text-[11px] tracking-wider text-cyan uppercase">
                  🔬 Bilimsel Metodoloji & İstatistiksel Standartlar
                </summary>
                <div className="mt-3 space-y-2 text-[11px] leading-relaxed text-metal">
                  <p>
                    <strong className="text-ice">1. Eğilim Yöntemi (OLS + Newey-West HAC):</strong> İklim zaman serilerindeki ardışık bağımlılık (otokorelasyon) ve değişen varyans nedeniyle standart OLS hataları yanıltıcı olabilir. Bu platformda 3 yıllık gecikme penceresiyle Newey-West HAC standart hataları kullanılmıştır.
                  </p>
                  <p>
                    <strong className="text-ice">2. Bonferroni Çoklu Test Düzeltmesi:</strong> 5 bölge ve 3 değişken için eşzamanlı olarak yürütülen 15 hipotez testi için aile bazlı hata oranı kontrol altına alınmış, p-değerleri ve güven aralıkları Bonferroni faktörüyle düzeltilmiştir.
                  </p>
                  <p>
                    <strong className="text-ice">3. Referans Dönemi (2001–2020):</strong> Aylık sapmalar, her takvim ayının 2001–2020 normallerine göre farkı olarak tanımlanır.
                  </p>
                  <p>
                    <strong className="text-ice">4. Veri Bütünlüğü:</strong> Hiçbir eksik ay yapay olarak üretilmemiş veya doldurulmamıştır; veri yetersiz olduğunda eğilim yerine "Veri yetersiz" durumu açıkça raporlanır.
                  </p>
                </div>
              </details>

              <p className="mt-3 text-[11px] text-metal">Eğilimler: tam ve ardışık yıllarda OLS, 3 yıllık Newey–West HAC; 15 test için Bonferroni düzeltmeli p ve aile güven aralığı. Yaklaşık yöntemdir; bant tahmin bandı değildir.</p>
              <aside className="mt-4 rounded-lg border border-electric/20 bg-electric/[0.05] px-3 py-2 text-[11px] leading-relaxed text-ice/85">
                <b className="font-semibold text-ice">Çözünürlük farkı:</b> Sıcaklık ve yağış (NASA POWER, MERRA-2) yaklaşık
                ½° × ⅝° boyutunda bir ızgara hücresini; NDVI (MODIS) nokta çevresindeki 250 m pikselleri temsil eder ve 16
                günlük kompozitlerden aylığa indirgenir. Haritada yakınlaştırmak veri çözünürlüğünü artırmaz. Alan adı bir
                etikettir; değerler idari sınır ortalaması değildir.
              </aside>
            </>
          )}
        </div>
      </div>
    </section>
  )
}
