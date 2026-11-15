import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { MONTHS_TR, digitsFor, formatNumber, formatSigned } from '../../analysis/format'
import type { Domain } from '../../analysis/chartDomain'
import type { VariableAnalysis } from '../../analysis/types'

const HEIGHT = 208
const MARGIN = { top: 10, right: 12, bottom: 34, left: 46 }

/** Eksen için yuvarlak adımlar (1, 2, 5 × 10ⁿ). */
function niceTicks([min, max]: Domain, count = 4): number[] {
  const raw = (max - min) / count
  const power = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= raw) ?? raw
  const ticks = []
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-6; v += step) ticks.push(Number(v.toFixed(10)))
  return ticks
}

function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    if (!ref.current) return
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)))
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])
  return [ref, width] as const
}

interface Props {
  analysis: VariableAnalysis
  domain: Domain
  period: { start_year: number; end_year: number }
  reference: { start_year: number; end_year: number }
  siteName: string
  /** Gösterilen yıl aralığı (dönem odağı). Yalnızca görünümü daraltır; eğilim tüm dönem üzerinden hesaplanmıştır. */
  window?: { start_year: number; end_year: number }
  /** Vurgulanan yıl (yıl kaydırıcısı). */
  highlightYear?: number
}

/**
 * Aylık sapma serisi (ince çizgi), yıllık ortalama sapmalar (noktalar) ve
 * OLS/HAC eğilimi (kalın çizgi + eğim aralığı bandı). Seriler renkle değil
 * işaret türüyle ayrışır. Eksik aylar çizilmez; çizgi orada kopar.
 */
export function AnomalyChart({ analysis, domain, period, reference, siteName, window, highlightYear }: Props) {
  const clipId = useId()
  const [wrapRef, width] = useWidth()
  const [cursor, setCursor] = useState<number | null>(null)
  const points = analysis.anomaly.points
  const line = analysis.trend.status === 'ok' ? analysis.trend.line ?? [] : []
  const digits = digitsFor(Math.max(Math.abs(domain[0]), Math.abs(domain[1])) / 4)

  const inner = { width: Math.max(0, width - MARGIN.left - MARGIN.right), height: HEIGHT - MARGIN.top - MARGIN.bottom }
  const x0 = window?.start_year ?? period.start_year
  const x1 = (window?.end_year ?? period.end_year) + 1
  const x = (time: number) => MARGIN.left + ((time - x0) / (x1 - x0)) * inner.width
  const y = (value: number) => MARGIN.top + ((domain[1] - value) / (domain[1] - domain[0])) * inner.height
  const monthTime = (p: { year: number; month: number }) => p.year + (p.month - 0.5) / 12

  const paths = useMemo(() => {
    const monthly: string[] = []
    let open = false
    for (const p of points) {
      if (p.anomaly === null) {
        open = false
        continue
      }
      monthly.push(`${open ? 'L' : 'M'}${x(monthTime(p)).toFixed(1)},${y(p.anomaly).toFixed(1)}`)
      open = true
    }
    const at = (p: { year: number }) => x(p.year + 0.5).toFixed(1)
    return {
      monthly: monthly.join(''),
      trend: line.map((p, i) => `${i ? 'L' : 'M'}${at(p)},${y(p.value).toFixed(1)}`).join(''),
      band: line.length
        ? `${line.map((p, i) => `${i ? 'L' : 'M'}${at(p)},${y(p.high).toFixed(1)}`).join('')}${
          [...line].reverse().map((p) => `L${at(p)},${y(p.low).toFixed(1)}`).join('')}Z`
        : '',
    }
    // x ve y; width ve domain'den türetilir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points, line, width, domain[0], domain[1], x0, x1])

  const yTicks = niceTicks(domain)
  const xTicks = []
  const span = x1 - x0
  const tickStep = span <= 6 ? 1 : span <= 12 ? 2 : 5
  for (let year = Math.ceil(x0 / tickStep) * tickStep; year < x1; year += tickStep) xTicks.push(year)
  // Görünür ay aralığı (dizin): imleç bunun dışına çıkmaz.
  const firstIndex = Math.max(0, (x0 - period.start_year) * 12)
  const lastIndex = Math.min(points.length - 1, (x1 - period.start_year) * 12 - 1)
  const clampIndex = (index: number) => Math.min(lastIndex, Math.max(firstIndex, index))

  const active = cursor === null ? null : points[cursor]
  const annual = active ? analysis.annual.find((item) => item.year === active.year) : null
  const trendPoint = active ? line.find((item) => item.year === active.year) : null

  const handlePointer = (event: PointerEvent<SVGRectElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const time = x0 + ((event.clientX - box.left) / box.width) * (x1 - x0)
    setCursor(clampIndex(Math.round((time - period.start_year) * 12 - 0.5)))
  }
  const handleKey = (event: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, PageUp: -12, PageDown: 12 }[event.key]
    if (event.key === 'Escape') {
      // İmleç açıksa Escape yalnızca onu kapatır; paneli kapatmaz.
      if (cursor !== null) event.preventDefault()
      return setCursor(null)
    }
    if (step === undefined) return
    event.preventDefault()
    setCursor((current) => clampIndex((current ?? lastIndex) + step))
  }

  const tooltipLeft = active ? Math.min(Math.max(x(monthTime(active)), MARGIN.left + 78), width - 86) : 0
  const label = `${siteName}: ${analysis.label} sapması, ${x0}–${x1 - 1}, birim ${analysis.unit}. ` +
    'Ok tuşlarıyla aylar arasında gezilebilir; yıllık değerler aşağıdaki tabloda.'

  return (
    <div ref={wrapRef} className="relative">
      {width > 0 && (
        <svg
          width={width} height={HEIGHT} role="img" aria-label={label} tabIndex={0}
          className="block rounded-md" onKeyDown={handleKey} onBlur={() => setCursor(null)}
        >
          {yTicks.map((tick) => (
            <g key={tick}>
              <line x1={MARGIN.left} x2={width - MARGIN.right} y1={y(tick)} y2={y(tick)}
                className={tick === 0 ? 'chart-zero' : 'chart-grid'} />
              <text x={MARGIN.left - 6} y={y(tick)} dy="0.32em" textAnchor="end" className="chart-tick">
                {formatSigned(tick, digits)}
              </text>
            </g>
          ))}
          {xTicks.map((year) => (
            <text key={year} x={x(year + 0.5)} y={HEIGHT - MARGIN.bottom + 14} textAnchor="middle" className="chart-tick">
              {year}
            </text>
          ))}
          <defs>
            <clipPath id={clipId}>
              <rect x={MARGIN.left} y={0} width={inner.width} height={HEIGHT} />
            </clipPath>
          </defs>
          {highlightYear !== undefined && highlightYear >= x0 && highlightYear < x1 && (
            <rect
              x={x(highlightYear)} y={MARGIN.top} width={Math.max(1, x(highlightYear + 1) - x(highlightYear))} height={inner.height}
              className="chart-highlight"
            />
          )}
          <g clipPath={`url(#${clipId})`}>
          {/* Referans dönemi: sapmaların ölçüldüğü taban. */}
          <line x1={x(reference.start_year)} x2={x(reference.end_year + 1)} y1={HEIGHT - 9} y2={HEIGHT - 9} className="chart-reference" />
          <text x={x(reference.start_year)} y={HEIGHT - 12} className="chart-tick">
            referans {reference.start_year}–{reference.end_year}
          </text>

          {paths.band && <path d={paths.band} className="chart-band" />}
          <path d={paths.monthly} className="chart-monthly" />
          {analysis.annual.map((item) => item.mean !== null && (
            <circle key={item.year} cx={x(item.year + 0.5)} cy={y(item.mean)} r={4} className="chart-annual" />
          ))}
          {paths.trend && <path d={paths.trend} className="chart-trend" />}
          </g>

          {active && (
            <g>
              <line x1={x(monthTime(active))} x2={x(monthTime(active))} y1={MARGIN.top} y2={MARGIN.top + inner.height} className="chart-cursor" />
              {active.anomaly !== null && <circle cx={x(monthTime(active))} cy={y(active.anomaly)} r={3.5} className="chart-cursor-dot" />}
            </g>
          )}
          <rect
            x={MARGIN.left} y={MARGIN.top} width={inner.width} height={inner.height} fill="transparent"
            onPointerMove={handlePointer} onPointerLeave={() => setCursor(null)}
          />
        </svg>
      )}

      {active && (
        <div className="chart-tooltip" style={{ left: tooltipLeft }} role="status">
          <p className="font-mono text-[10px] tracking-wider text-metal uppercase">
            {MONTHS_TR[active.month - 1]} {active.year}
          </p>
          {active.anomaly === null || active.value === null ? (
            <p className="text-ice">Bu ay için veri yok</p>
          ) : (
            <>
              <p><b className="text-ice">{formatSigned(active.anomaly, digits)} {analysis.unit}</b> <span className="text-metal">aylık sapma</span></p>
              <p className="text-metal">değer {formatNumber(active.value, digits)} {analysis.unit}</p>
            </>
          )}
          {annual && annual.mean !== null && (
            <p><b className="text-ice">{formatSigned(annual.mean, digits)}</b> <span className="text-metal">{active.year} yıllık ort. sapma</span></p>
          )}
          {trendPoint && (
            <p><b className="text-ice">{formatSigned(trendPoint.value, digits)}</b> <span className="text-metal">eğilim doğrusu</span></p>
          )}
        </div>
      )}

      <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-metal" aria-label="Grafik işaretleri">
        <li className="flex items-center gap-1.5"><svg width="18" height="8" aria-hidden="true"><path d="M0,4H18" className="chart-monthly" /></svg>aylık sapma</li>
        <li className="flex items-center gap-1.5"><svg width="10" height="10" aria-hidden="true"><circle cx="5" cy="5" r="4" className="chart-annual" /></svg>yıllık ortalama sapma</li>
        {line.length > 0 && (
          <li className="flex items-center gap-1.5">
            <svg width="18" height="10" aria-hidden="true"><rect width="18" height="10" className="chart-band" /><path d="M0,5H18" className="chart-trend" /></svg>
            OLS eğilimi ve %{Math.round((analysis.trend.confidence ?? 0.95) * 100)} HAC–Bonferroni eğim aralığı
          </li>
        )}
      </ul>

      <details className="mt-1.5 text-[11px] text-metal">
        <summary className="cursor-pointer select-none hover:text-ice">Veri tablosu (yıllık)</summary>
        <div className="mt-1 max-h-40 overflow-y-auto" tabIndex={0}>
          <table className="w-full text-left tabular-nums">
            <caption className="sr-only">{siteName}: {analysis.label}, yıllık ortalama sapma ({analysis.unit})</caption>
            <thead>
              <tr className="text-metal"><th className="pr-3 font-normal">Yıl</th><th className="pr-3 font-normal">Yıllık ort. sapma ({analysis.unit})</th><th className="pr-3 font-normal">Geçerli ay</th><th className="font-normal">Eğilim doğrusu</th></tr>
            </thead>
            <tbody>
              {analysis.annual.map((item) => {
                const fitted = line.find((p) => p.year === item.year)
                return (
                  <tr key={item.year} className="border-t border-ice/5 text-ice/85">
                    <td className="pr-3">{item.year}</td>
                    <td className="pr-3">{item.mean === null ? 'yetersiz ay' : formatSigned(item.mean, digits)}</td>
                    <td className="pr-3">{item.n_months}/12</td>
                    <td>{fitted ? formatSigned(fitted.value, digits) : '—'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  )
}
