import { useEffect, useRef, useState } from 'react'
import { sendChatMessage } from '../api/chat'
import { COUNTRY_NAMES, type Country } from '../emissions/types'
import { useCosmicStore } from '../store/useCosmicStore'
import {
  SCENARIOS,
  SCENARIO_NOTES,
  SCENARIO_YEARS,
  fetchProjections,
  segments,
  type ProjectionPoint,
  type ProjectionsResult,
  type Scenario,
} from './types'

const signed = (n: number | null, digits = 2) =>
  n === null
    ? 'Sonuç yok'
    : `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toLocaleString('tr-TR', {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      })}`
const selectClass = 'rounded border border-electric/30 bg-[#0B1026] px-2 py-1.5 text-xs text-ice'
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

/** Tüm küçük grafikler aynı dikey ölçeği kullanır; ülkeler göz kararı kıyaslanabilir. */
function sharedDomain(data: ProjectionsResult, scenario: Scenario): [number, number] {
  const values = data.countries
    .flatMap((c) => [...c.historical, ...(c.scenarios[scenario] ?? [])])
    .flatMap((p: ProjectionPoint) => (p.low === null || p.high === null ? [] : [p.low, p.high]))
  if (!values.length) return [-1, 1]
  return [Math.floor(Math.min(0, ...values)), Math.ceil(Math.max(1, ...values))]
}

export function FutureLabPanel() {
  // Seçim ortak store'dadır: ASTRA ekrandaki ülke, senaryo ve yılı `future` bağlamı olarak alır.
  const selection = useCosmicStore((s) => s.futureSelection)
  const setSelection = useCosmicStore((s) => s.setFutureSelection)
  const setView = useCosmicStore((s) => s.setActiveView)
  const openChat = useCosmicStore((s) => s.openChat)
  const chatLoading = useCosmicStore((s) => s.chat.isLoading)
  const [retry, setRetry] = useState(0)
  const [response, setResponse] = useState<{ key: string; data?: ProjectionsResult; error?: string } | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const key = JSON.stringify({ countries: selection.countries, scenarios: [selection.scenario] })
  useEffect(() => {
    heading.current?.focus()
  }, [])
  useEffect(() => {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 20_000)
    let live = true
    fetchProjections(JSON.parse(key), controller.signal)
      .then((data) => {
        if (live) setResponse({ key, data })
      })
      .catch((error) => {
        if (live)
          setResponse({
            key,
            error: controller.signal.aborted
              ? 'Projeksiyon isteği zaman aşımına uğradı.'
              : String(error.message ?? error),
          })
      })
      .finally(() => clearTimeout(timeout))
    return () => {
      live = false
      clearTimeout(timeout)
      controller.abort()
    }
  }, [key, retry])
  const data = response?.key === key ? response.data : undefined
  const error = response?.key === key ? response.error : undefined
  const label = SCENARIOS[selection.scenario as Scenario]
  return (
    <section
      className="analysis-panel emissions-panel page-panel holo-panel"
      aria-labelledby="future-title"
      onKeyDown={(e) => {
        if (e.key === 'Escape') setView('home')
      }}
    >
      <header className="flex items-center gap-3 border-b border-electric/15 px-4 py-3">
        <div>
          <h2 ref={heading} tabIndex={-1} id="future-title" className="text-sm text-cyan outline-none">
            Gelecek Laboratuvarı · sıcaklık projeksiyonları
          </h2>
          <p className="mt-1 text-[11px] text-metal">
            NASA NEX-GDDP-CMIP6 v2.0 ·{' '}
            <span className="rounded border border-metal/40 px-1 py-px text-ice">Model projeksiyonu</span> · gözlem veya
            tahmin değildir
          </p>
        </div>
        <button
          className="ml-auto rounded border border-electric/20 px-2 py-1 text-xs"
          onClick={() => setView('home')}
          aria-label="Gelecek Laboratuvarını kapat"
        >
          Kapat
        </button>
      </header>
      <div className="min-h-0 overflow-y-auto p-4">
        <div role="group" aria-label="Gösterilecek ülkeler" className="flex flex-wrap gap-2">
          {(Object.keys(COUNTRY_NAMES) as Country[]).map((iso) => {
            const active = selection.countries.includes(iso)
            return (
              <button
                key={iso}
                aria-pressed={active}
                disabled={active && selection.countries.length === 1}
                className={`rounded border px-3 py-1.5 text-xs disabled:opacity-80 ${
                  active ? 'border-cyan bg-cyan/10 text-ice' : 'border-metal/30 text-metal'
                }`}
                onClick={() =>
                  setSelection({
                    ...selection,
                    countries: active
                      ? selection.countries.filter((c) => c !== iso)
                      : (Object.keys(COUNTRY_NAMES) as Country[]).filter(
                          (c: Country) => c === iso || selection.countries.includes(c)
                        ),
                  })
                }
              >
                {COUNTRY_NAMES[iso]}
              </button>
            )
          })}
        </div>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-[11px] text-metal">
            Senaryo
            <select
              className={selectClass}
              value={selection.scenario}
              onChange={(e) => setSelection({ ...selection, scenario: e.target.value as Scenario })}
            >
              {(Object.keys(SCENARIOS) as Scenario[]).map((s) => (
                <option key={s} value={s}>
                  {SCENARIOS[s]} · {SCENARIO_NOTES[s]}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-[11px] text-metal">
            İncelenen yıl
            <select
              className={selectClass}
              value={selection.year}
              onChange={(e) => setSelection({ ...selection, year: Number(e.target.value) })}
            >
              {SCENARIO_YEARS.map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
          </label>
        </div>
        {error ? (
          <div role="alert" className="mt-4 text-sm text-amber-200">
            {error}
            <button className="ml-3 underline" onClick={() => setRetry(retry + 1)}>
              Tekrar dene
            </button>
          </div>
        ) : !data ? (
          <p role="status" className="py-6 text-sm text-metal">
            Projeksiyonlar yükleniyor…
          </p>
        ) : (
          <>
            <p className="mt-3 text-xs text-ice">
              Yıllık ortalama sıcaklık farkı (°C) · her modelin kendi {data.reference.start_year}–
              {data.reference.end_year} ortalamasına göre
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
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {data.countries.map((c) => (
                <ProjectionChart
                  key={c.iso}
                  country={c}
                  scenario={selection.scenario}
                  year={selection.year}
                  domain={sharedDomain(data, selection.scenario)}
                  reference={data.reference}
                />
              ))}
            </div>
            <button
              disabled={chatLoading}
              className="mt-4 rounded border border-cyan/50 px-3 py-2 text-xs text-cyan disabled:opacity-50"
              onClick={() => {
                openChat()
                void sendChatMessage(
                  'Seçili ülkelerin iklim projeksiyonu aralıklarını gerçek NEX-GDDP-CMIP6 model sonuçlarına dayanarak özetle. Bunun bir tahmin değil senaryo olduğunu belirt.'
                )
              }}
            >
              ASTRA ile bu projeksiyonları yorumla
            </button>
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
                Her ülke, içindeki tek bir küçük örnek kutuyla temsil edilir (yaklaşık 1°×1°). Değerler ülke ortalaması
                değildir.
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
                görünüm CO₂ panelinden ve NASA çalışma alanı analizlerinden ayrıdır.
              </p>
              <a className="text-cyan underline" href={data.source.url} target="_blank" rel="noreferrer">
                {data.source.title} — veri kaynağı
              </a>
            </aside>
          </>
        )}
      </div>
    </section>
  )
}
