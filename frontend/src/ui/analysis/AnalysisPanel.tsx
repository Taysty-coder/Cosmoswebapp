import { useEffect, useRef, type KeyboardEvent } from 'react'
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
