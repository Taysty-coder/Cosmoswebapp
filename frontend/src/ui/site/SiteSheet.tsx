import { useState, type KeyboardEvent } from 'react'
import { anomalyDomain } from '../../analysis/chartDomain'
import { formatSigned, digitsFor } from '../../analysis/format'
import { VARIABLE_IDS, VARIABLE_SHORT_LABELS } from '../../analysis/types'
import { useCosmicStore } from '../../store/useCosmicStore'
import { ChartCard, ComparisonTable, Fingerprint } from '../analysis/parts'
import { chip, chipOff, chipOn } from './siteUi'

const PERIODS = [
  { id: 'all', label: 'Tüm seri', start_year: 2001, end_year: 2025 },
  { id: '2001-2010', label: '2001–2010', start_year: 2001, end_year: 2010 },
  { id: '2011-2020', label: '2011–2020', start_year: 2011, end_year: 2020 },
  { id: '2021-2025', label: '2021–2025', start_year: 2021, end_year: 2025 },
] as const
type PeriodId = (typeof PERIODS)[number]['id']

const tab = 'border-b-2 px-2 py-1.5 font-mono text-[11px] tracking-wider uppercase transition-colors'

/**
 * Alan kartının alt sayfası: "Grafik" sekmesinde sapma grafiği (karşılaştırmada iki
 * grafik ve özellik tablosu), "Ayrıntı" sekmesinde parmak izi, ilişkiler ve yöntem.
 * Varsayılan kapalıdır. Dönem odağı ve yıl kaydırıcısı yalnızca görünümü değiştirir.
 */
export function SiteSheet() {
  const regional = useCosmicStore((state) => state.activeView === 'data' && state.analysisPanelOpen)
  const sheet = useCosmicStore((state) => state.siteSheet)
  const analysis = useCosmicStore((state) => state.analysis)
  const compareSiteId = useCosmicStore((state) => state.compareSiteId)
  const variable = useCosmicStore((state) => state.variable)
  const setVariable = useCosmicStore((state) => state.setVariable)
  const setSiteSheet = useCosmicStore((state) => state.setSiteSheet)

  const [periodId, setPeriodId] = useState<PeriodId>('all')
  const [year, setYear] = useState<number | null>(null)

  const result = analysis.result
  if (!regional || sheet === null || analysis.status !== 'ready' || !result) return null

  const comparison = compareSiteId ? analysis.comparison : null
  const shown = [result, ...(comparison ? [comparison.b] : [])]
  const domain = anomalyDomain(shown.map((item) => item.variables[variable]))
  const period = PERIODS.find((p) => p.id === periodId) ?? PERIODS[0]
  const focus = periodId === 'all' ? undefined : { start_year: period.start_year, end_year: period.end_year }
  const anomalyView = variable !== 'NDVI'
  const yearDigits = domain ? digitsFor(Math.max(Math.abs(domain[0]), Math.abs(domain[1])) / 4) : 2
  const shownYear = year !== null && year >= period.start_year && year <= period.end_year ? year : null

  const choosePeriod = (id: PeriodId) => {
    setPeriodId(id)
    const next = PERIODS.find((p) => p.id === id)!
    if (year !== null && (year < next.start_year || year > next.end_year)) setYear(null)
  }

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && !event.defaultPrevented) {
      event.preventDefault()
      setSiteSheet(null)
    }
  }

  return (
    <section className="site-sheet holo-panel" aria-label="Alan grafiği ve ayrıntı" onKeyDown={handleKeyDown}>
      <header className="flex items-center gap-2 border-b border-electric/15 px-4">
        <div role="tablist" aria-label="Alt sayfa" className="flex gap-2">
          <button
            type="button" role="tab" aria-selected={sheet === 'chart'} onClick={() => setSiteSheet('chart')}
            className={`${tab} ${sheet === 'chart' ? 'border-cyan text-cyan' : 'border-transparent text-metal hover:text-ice'}`}
          >
            Grafik
          </button>
          <button
            type="button" role="tab" aria-selected={sheet === 'detail'} onClick={() => setSiteSheet('detail')}
            className={`${tab} ${sheet === 'detail' ? 'border-cyan text-cyan' : 'border-transparent text-metal hover:text-ice'}`}
          >
            Ayrıntı
          </button>
        </div>
        <button
          type="button" onClick={() => setSiteSheet(null)} aria-label="Alt sayfayı kapat" title="Kapat"
          className="ml-auto grid size-7 place-items-center rounded-md text-metal transition-colors hover:bg-ice/10 hover:text-ice"
        >
          <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <path d="M5 5l10 10M15 5L5 15" strokeLinecap="round" />
          </svg>
        </button>
      </header>

      <div className="@container min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {sheet === 'chart' ? (
          <>
            <div className="flex flex-wrap items-center gap-1.5">
              <div role="group" aria-label="Değişken" className="flex flex-wrap gap-1.5">
                {VARIABLE_IDS.map((id) => (
                  <button key={id} type="button" aria-pressed={variable === id} onClick={() => setVariable(id)} className={`${chip} ${variable === id ? chipOn : chipOff}`}>
                    {VARIABLE_SHORT_LABELS[id]}
                  </button>
                ))}
              </div>
            </div>

            {anomalyView && (
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-electric/10 pt-2 text-[11px]">
                <div role="group" aria-label="Dönem odağı" className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-[10px] tracking-wider text-metal uppercase">Dönem:</span>
                  {PERIODS.map((p) => (
                    <button
                      key={p.id} type="button" aria-pressed={periodId === p.id} onClick={() => choosePeriod(p.id)}
                      className={`rounded border px-2 py-0.5 font-mono text-[10px] transition-colors ${
                        periodId === p.id ? 'border-cyan bg-cyan/20 text-cyan' : 'border-electric/20 text-metal hover:text-ice'}`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <label className="flex min-w-[12rem] flex-1 items-center gap-2 font-mono text-[10px] text-metal">
                  <span className="whitespace-nowrap">Yıl: <b className="text-cyan">{shownYear ?? '—'}</b></span>
                  <input
                    type="range" min={period.start_year} max={period.end_year} value={shownYear ?? period.end_year}
                    onChange={(event) => setYear(Number(event.target.value))}
                    aria-label="Vurgulanan yıl"
                    className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-electric/20 accent-cyan"
                  />
                </label>
              </div>
            )}

            {anomalyView && shownYear !== null && (
              <ul className="mt-2 space-y-0.5 text-[11px] text-metal" aria-label={`${shownYear} yıllık ortalama sapma`}>
                {shown.map((item) => {
                  const entry = item.variables[variable].annual.find((a) => a.year === shownYear)
                  const unit = item.variables[variable].unit
                  return (
                    <li key={item.site.id}>
                      {item.site.name} · {shownYear}:{' '}
                      {entry && entry.mean !== null
                        ? <b className="text-ice">{formatSigned(entry.mean, yearDigits)} {unit}</b>
                        : 'yetersiz ay'}{' '}
                      yıllık ortalama sapma{entry ? ` (${entry.n_months}/12 ay)` : ''}
                    </li>
                  )
                })}
              </ul>
            )}

            <div className={`mt-3 grid gap-5 ${comparison ? '@3xl:grid-cols-2' : ''}`}>
              <ChartCard analysis={result} variable={variable} domain={domain} badge={comparison ? 'A' : undefined} window={focus} highlightYear={shownYear ?? undefined} />
              {comparison && (
                <ChartCard analysis={comparison.b} variable={variable} domain={domain} badge="B" window={focus} highlightYear={shownYear ?? undefined} />
              )}
            </div>
            {comparison && <p className="mt-2 text-[11px] text-metal">İki grafik aynı yatay ve dikey eksenleri kullanır.</p>}
            {anomalyView && (
              <p className="mt-2 text-[11px] text-metal">
                Eğilim her zaman {result.period.start_year}–{result.period.end_year} tüm serisi üzerinden hesaplanmıştır; dönem odağı yalnızca görünümü daraltır.
              </p>
            )}
            {comparison && <div className="mt-4"><ComparisonTable comparison={comparison} /></div>}
          </>
        ) : (
          <>
            <div className={`grid gap-5 ${comparison ? '@3xl:grid-cols-2' : ''}`}>
              <Fingerprint analysis={result} />
              {comparison && <Fingerprint analysis={comparison.b} />}
            </div>

            <details className="mt-4 text-xs text-ice/85">
              <summary className="cursor-pointer text-cyan">Değişken ilişkileri · betimleyici analiz</summary>
              <p className="my-2">Yalnızca ortak geçerli aylarda takvim ayı etkisi ve doğrusal eğilim çıkarılır. Katsayı nedensellik veya istatistiksel anlamlılık göstermez.</p>
              {(result.relationships ?? []).map((r) => (
                <p key={r.id} className="my-2">
                  {r.variables.map((v) => VARIABLE_SHORT_LABELS[v]).join(' ↔ ')}:{' '}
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

            <details className="mt-3 text-xs text-ice/85">
              <summary className="cursor-pointer text-cyan">Yöntem</summary>
              <div className="mt-2 space-y-2 text-[11px] leading-relaxed text-metal">
                <p><strong className="text-ice">Eğilim:</strong> tam ve ardışık yıllarda OLS, 3 yıllık gecikmeli Newey–West HAC standart hataları.</p>
                <p><strong className="text-ice">Çoklu test</strong> — Katalogdaki alan ve değişkenlerin oluşturduğu test ailesi için p değerlerine ve güven aralıklarına Bonferroni düzeltmesi uygulanır.</p>
                <p><strong className="text-ice">Referans:</strong> aylık sapmalar her takvim ayının {result.reference.start_year}–{result.reference.end_year} normaline göre farktır.</p>
                <p><strong className="text-ice">Eksik veri:</strong> eksik ay doldurulmaz; veri yetersizse eğilim yerine “Veri yetersiz” yazılır.</p>
              </div>
            </details>

            <aside className="mt-3 rounded-lg border border-electric/20 bg-electric/[0.05] px-3 py-2 text-[11px] leading-relaxed text-ice/85">
              <b className="font-semibold text-ice">Çözünürlük farkı:</b> Sıcaklık ve yağış (NASA POWER, MERRA-2) yaklaşık
              ½° × ⅝° boyutunda bir ızgara hücresini; NDVI (MODIS) nokta çevresindeki 250 m pikselleri temsil eder ve 16
              günlük kompozitlerden aylığa indirgenir. Haritada yakınlaştırmak veri çözünürlüğünü artırmaz. Alan adı bir
              etikettir; değerler idari sınır ortalaması değildir.
            </aside>
          </>
        )}
      </div>
    </section>
  )
}
