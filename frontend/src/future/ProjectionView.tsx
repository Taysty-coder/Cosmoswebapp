import {
  SCENARIOS,
  segments,
  signed,
  sharedDomain,
  type FutureSelection,
  type ProjectionsResult,
  type Scenario,
} from './types'

const W = 330,
  H = 190,
  LEFT = 38,
  RIGHT = W - 10,
  TOP = 14,
  BOTTOM = H - 24
const FIRST_YEAR = 1995,
  LAST_YEAR = 2100

type CountryResult = ProjectionsResult['countries'][number]

/** Bir ülkenin örnek kutusu: gri tarihsel model yayılımı, renkli senaryo yayılımı ve ortanca çizgisi. */
function ProjectionChart({
  country,
  scenario,
  year,
  domain,
  reference,
}: {
  country: CountryResult
  scenario: Scenario
  year: number
  domain: [number, number]
  reference: ProjectionsResult['reference']
}) {
  const [low, high] = domain
  const x = (value: number) => LEFT + ((value - FIRST_YEAR) / (LAST_YEAR - FIRST_YEAR)) * (RIGHT - LEFT)
  const y = (value: number) => BOTTOM - ((value - low) / (high - low)) * (BOTTOM - TOP)
  const band = (points: ReturnType<typeof segments>[number]) =>
    `M${points.map((p) => `${x(p.year)},${y(p.high)}`).join(' L')} L${[...points]
      .reverse()
      .map((p) => `${x(p.year)},${y(p.low)}`)
      .join(' L')} Z`
  const line = (points: ReturnType<typeof segments>[number]) =>
    `M${points.map((p) => `${x(p.year)},${y(p.median)}`).join(' L')}`
  const future = country.scenarios[scenario] ?? []
  const ticks = []
  for (let tick = Math.ceil(low); tick <= high; tick += Math.max(1, Math.round((high - low) / 5))) ticks.push(tick)
  return (
    <figure className="min-w-0 rounded border border-electric/15 p-2">
      <figcaption className="text-xs text-ice">
        {country.name}
        <span className="block text-[11px] text-metal">Örnek kutu: {country.box.label}</span>
      </figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        className="mt-1 w-full"
        aria-label={`${country.name} örnek kutusu, ${SCENARIOS[scenario]}: ${reference.start_year}–${reference.end_year} ortalamasına göre yıllık sıcaklık farkı, model ortancası ve model aralığı`}
      >
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={LEFT} x2={RIGHT} y1={y(tick)} y2={y(tick)} className={tick === 0 ? 'chart-zero' : 'chart-grid'} />
            <text x={LEFT - 5} y={y(tick) + 3.5} textAnchor="end" className="chart-tick">
              {signed(tick, 0)}
            </text>
          </g>
        ))}
        {segments(country.historical).map((seg, i) => (
          <g key={i}>
            <path d={band(seg)} className="fill-metal/15" />
            <path d={line(seg)} fill="none" stroke="#94a3b8" strokeWidth="1.2" />
          </g>
        ))}
        <line x1={x(year)} x2={x(year)} y1={TOP} y2={BOTTOM} className="chart-cursor" strokeDasharray="2 4" />
        {segments(future).map((seg, i) => (
          <g key={i}>
            {seg.length > 1 && <path d={band(seg)} className="fill-cyan/20" />}
            {seg.length > 1 && <path d={line(seg)} fill="none" stroke="#22d3ee" strokeWidth="1.6" />}
            {/* Her senaryo yılı tek bir yıl değeridir: nokta ortanca, dikey çizgi model aralığı. */}
            {seg.map((p) => (
              <g key={p.year}>
                <line x1={x(p.year)} x2={x(p.year)} y1={y(p.low)} y2={y(p.high)} stroke="#22d3ee" strokeWidth="1" opacity=".7" />
                <circle cx={x(p.year)} cy={y(p.median)} r={p.year === year ? 4 : 2.5} fill="#22d3ee" stroke="#0b1026" strokeWidth="1">
                  <title>{`${p.year}: ortanca ${signed(p.median)} °C, model aralığı ${signed(p.low)} … ${signed(p.high)} °C (${p.n_models} model)`}</title>
                </circle>
              </g>
            ))}
          </g>
        ))}
        {[FIRST_YEAR, 2014, 2030, 2050, 2100].map((tick, i) => (
          <text key={tick} x={x(tick)} y={H - 8} textAnchor={i === 0 ? 'start' : tick === LAST_YEAR ? 'end' : 'middle'} className="chart-tick">
            {tick}
          </text>
        ))}
      </svg>
      {country.excluded_models.length > 0 && (
        <p className="text-[11px] text-amber-200">
          Referans dönemi eksik olduğu için dışarıda kalan modeller: {country.excluded_models.join(', ')}.
        </p>
      )}
    </figure>
  )
}

/**
 * Gelecek Laboratuvarı içeriği (alt sayfanın Projeksiyon sekmesi): açıklama, ülke başına
 * küçük grafik, incelenen yıl tablosu ve kaynak notları. Değerler ülke içi örnek kutuya aittir.
 */
export function ProjectionView({ data, selection }: { data: ProjectionsResult; selection: FutureSelection }) {
  const label = SCENARIOS[selection.scenario]
  const domain = sharedDomain(data, selection.scenario)
  return (
    <>
      <p className="text-xs text-ice">
        Yıllık ortalama sıcaklık farkı (°C) · her modelin kendi {data.reference.start_year}–{data.reference.end_year} ortalamasına göre ·{' '}
        <span className="rounded border border-metal/40 px-1 py-px">Model projeksiyonu</span> · gözlem veya tahmin değildir
      </p>
      <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-metal">
        <span>
          <svg width="22" height="10" aria-hidden="true" className="mr-1 inline">
            <rect y="1" width="22" height="8" fill="#94a3b8" opacity=".3" />
            <path d="M0 5H22" stroke="#94a3b8" strokeWidth="1.5" />
          </svg>
          Tarihsel model çalışması (ortanca ve aralık)
        </span>
        <span>
          <svg width="22" height="10" aria-hidden="true" className="mr-1 inline">
            <rect y="1" width="22" height="8" fill="#22d3ee" opacity=".25" />
            <path d="M0 5H22" stroke="#22d3ee" strokeWidth="2" />
          </svg>
          {label} (ortanca ve en düşük–en yüksek model)
        </span>
      </p>
      <div className="mt-3 grid gap-3 @2xl:grid-cols-2">
        {data.countries.map((c) => (
          <ProjectionChart key={c.iso} country={c} scenario={selection.scenario} year={selection.year} domain={domain} reference={data.reference} />
        ))}
      </div>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-max text-left text-xs [&_td]:pr-4 [&_th]:pr-4">
          <caption className="mb-2 text-left text-metal">
            {selection.year} · {label} · {data.reference.start_year}–{data.reference.end_year} ortalamasına göre fark (°C)
          </caption>
          <thead>
            <tr className="border-b border-metal/20">
              <th className="py-2">Örnek kutu</th>
              <th>Model ortancası</th>
              <th>En düşük model</th>
              <th>En yüksek model</th>
              <th>Model sayısı</th>
            </tr>
          </thead>
          <tbody>
            {data.countries.map((c) => {
              const p = c.scenarios[selection.scenario]?.find((v) => v.year === selection.year)
              return (
                <tr key={c.iso} className="border-b border-metal/10">
                  <th className="py-2 font-normal">
                    {c.name}
                    <span className="block text-[11px] text-metal">{c.box.label}</span>
                  </th>
                  {!p || p.status !== 'ok' ? (
                    <td colSpan={3}>En az {data.min_models} model gerekli; sonuç üretilmedi.</td>
                  ) : (
                    <>
                      <td>{signed(p.median)}</td>
                      <td>{signed(p.low)}</td>
                      <td>{signed(p.high)}</td>
                    </>
                  )}
                  <td>{p?.n_models ?? 0}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <aside className="mt-4 space-y-2 rounded border border-electric/20 p-3 text-[11px] leading-relaxed text-metal">
        <p className="text-ice">
          Her ülke, içindeki tek bir küçük örnek kutuyla temsil edilir (yaklaşık 1°×1°). Değerler ülke ortalaması değildir.
        </p>
        <ul className="list-disc space-y-1 pl-4">
          {data.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
        <p>{data.method}</p>
        <p>
          Modeller: {data.models.join(', ')}.
          {data.provenance.files !== undefined && ` ${data.provenance.files} gerçek NetCDF kesitinden hesaplandı.`} Bu
          görünüm CO₂ verisinden ve NASA çalışma alanı analizlerinden ayrıdır.
        </p>
        <a className="text-cyan underline" href={data.source.url} target="_blank" rel="noreferrer">
          {data.source.title} — veri kaynağı
        </a>
      </aside>
    </>
  )
}
