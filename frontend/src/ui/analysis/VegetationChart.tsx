import type { VariableAnalysis } from '../../analysis/types'

/** Fixed, shared NDVI axis; missing months break the line. No inferred trend. */
export function VegetationChart({ item }: { item: VariableAnalysis }) {
  const data = item.observations
  if (!data) return null
  const x = (i: number) => 45 + i / Math.max(1, data.points.length - 1) * 530
  const y = (v: number) => 170 - (v + 0.2) / 1.2 * 150
  const path = data.points.map((p, i) => {
    if (p.value === null) return ''
    const connected = i > 0 && data.points[i - 1].value !== null
    return `${connected ? 'L' : 'M'}${x(i)},${y(p.value)}`
  }).join(' ')
  return <div>
    <p className="text-xs text-metal">{data.period.start_year}–{data.period.end_year} · Kalite filtreli NDVI; uzun dönem eğilimi değildir.</p>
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
      <div className="max-h-48 overflow-auto"><table className="w-full"><thead><tr><th>Ay</th><th>NDVI</th></tr></thead><tbody>
        {data.points.map(p => <tr key={`${p.year}-${p.month}`}><td>{p.year}-{String(p.month).padStart(2, '0')}</td><td>{p.value === null ? 'Veri yok' : p.value.toLocaleString('tr-TR')}</td></tr>)}
      </tbody></table></div>
    </details>
  </div>
}
