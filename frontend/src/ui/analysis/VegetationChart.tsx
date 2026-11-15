import type { VariableAnalysis } from '../../analysis/types'
import { formatNumber, formatPercent, formatSigned, MONTHS_TR } from '../../analysis/format'

const seasons = { winter: 'Kış', spring: 'İlkbahar', summer: 'Yaz', autumn: 'Sonbahar' }
const show = (value: number | null) => value === null ? '—' : formatNumber(value, 4)
const change = (value: number | null | undefined) => value == null ? '—' : formatSigned(value, 5)

/** Sabit, ortak NDVI ekseni; eksik aylarda çizgi kesilir. */
export function VegetationChart({ item }: { item: VariableAnalysis }) {
  const data = item.observations
  if (!data) return null
  const recent = item.recent_ndvi
  const x = (i: number) => 45 + i / Math.max(1, data.points.length - 1) * 530
  const y = (v: number) => 170 - (v + 0.2) / 1.2 * 150
  const path = data.points.map((p, i) => {
    if (p.value === null) return ''
    const connected = i > 0 && data.points[i - 1].value !== null
    return `${connected ? 'L' : 'M'}${x(i)},${y(p.value)}`
  }).join(' ')
  return <div>
    <h4 className="text-sm font-semibold text-ice">Kısa Dönem NDVI Değişimi</h4>
    <p className="mt-1 text-xs text-metal">Analiz dönemi: {data.period.start_year}–{data.period.end_year} · Kalite filtreli NDVI
      {recent && <> · {formatPercent(recent.coverage_fraction)} kapsama ({item.coverage.valid_months}/{item.coverage.expected_months} ay)</>}
    </p>
    <p className="mt-1 text-xs text-metal">Uzun dönem eğilimi hesaplanamadı. {item.trend.message}</p>
    <svg viewBox="0 0 600 210" role="img" aria-label="Aylık NDVI değerleri. Eksik aylarda çizgi kesilir; değerler aşağıdaki tabloda.">
      {[-0.2, 0, 0.4, 0.8, 1].map(v => <g key={v}>
        <line x1="45" x2="575" y1={y(v)} y2={y(v)} stroke="#94A3B8" opacity="0.2" />
        <text x="38" y={y(v) + 4} textAnchor="end" fill="#94A3B8" fontSize="11">{v.toLocaleString('tr-TR')}</text>
      </g>)}
      {data.points.map((p, i) => p.month === 1 && <text key={p.year} x={x(i)} y="193" fill="#94A3B8" fontSize="11">{p.year}</text>)}
      <path d={path} fill="none" stroke="#22D3EE" strokeWidth="2" />
      {data.points.map((p, i) => p.value !== null && <circle key={i} cx={x(i)} cy={y(p.value)} r="2" fill="#22D3EE"><title>{`${p.year}-${p.month}: ${p.value}`}</title></circle>)}
    </svg>
    <details className="text-xs text-metal"><summary>Aylık değerler ve eksikler</summary>
      <div className="max-h-48 overflow-auto"><table className="mt-1 w-full text-left"><thead><tr><th>Ay</th><th>NDVI</th><th>Önceki yıla fark</th></tr></thead><tbody>
      {data.points.map(p => <tr key={`${p.year}-${p.month}`}><td>{p.year}-{String(p.month).padStart(2, '0')}</td><td>{show(p.value)}</td><td>{change(p.change_from_previous_year)}</td></tr>)}
      </tbody></table></div>
      <p className="mt-1">Fark, bir önceki yılın aynı ayına göredir. —: yeterli gözlem yok.</p>
    </details>
    {recent && (
      <div className="mt-3 space-y-2 text-xs text-metal">
        {recent.trend.status === 'ok' ? (
          <p><b className="text-ice">Betimleyici eğim: {change(recent.trend.slope_per_year)} NDVI/yıl.</b>
            {' '}Takvim ayı etkileri hesaba katıldı. Anlamlılık testi yapılmadı.</p>
        ) : <p role="status">{recent.trend.message}</p>}
        <p>Dönem ortalaması: <b className="text-ice">{show(recent.period_mean)}</b></p>
        <details>
          <summary>Yıllık ortalamalar ve değişimler</summary>
          <div className="overflow-x-auto">
            <table className="mt-1 w-full text-left">
              <thead><tr><th>Yıl</th><th>Ortalama</th><th>Geçerli ay</th><th>Yıllık fark</th><th>Ortak ay</th></tr></thead>
              <tbody>{recent.annual.map(row => <tr key={row.year}>
                <td>{row.year}</td><td>{show(row.mean)}</td><td>{row.n_months}/12</td>
                <td>{change(row.change_from_previous)}</td><td>{row.paired_months || '—'}</td>
              </tr>)}</tbody>
            </table>
          </div>
          <p className="mt-1">Yıllık ortalama 12 geçerli ay gerektirir. Yıllık fark, önceki yılla en az {recent.min_paired_months} ortak takvim ayı varsa hesaplanır.</p>
        </details>
        <details>
          <summary>Mevsimsel dağılım ve örnek sayıları</summary>
          <dl className="my-1 grid grid-cols-2 gap-x-3 gap-y-1">
            {recent.seasonal.map(row => <div key={row.season}>
              <dt>{seasons[row.season]}</dt><dd className="text-ice">{show(row.mean)} · {row.n_months} gözlem</dd>
            </div>)}
          </dl>
          <p>Dönem ve mevsim ortalamalarında her takvim ayı eşit ağırlıktadır; ay başına en az {recent.min_years_per_calendar_month} gözlem gerekir. Eksikler doldurulmadı.</p>
          <p className="mt-1">Geçerli gözlem: {recent.monthly_counts.map((count, i) => `${MONTHS_TR[i]} ${count}`).join(' · ')}</p>
        </details>
      </div>
    )}
  </div>
}
