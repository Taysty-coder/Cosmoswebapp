import { useEffect, useRef, useState } from 'react'
import { sendChatMessage } from '../api/chat'
import { useCosmicStore } from '../store/useCosmicStore'
import { ReductionTable } from './ReductionTable'
import { COUNTRY_NAMES, fetchEmissions, type Country, type EmissionsResult } from './types'

const COLORS: Record<Country, string> = { TUR: '#22d3ee', CHN: '#fbbf24', EGY: '#c4b5fd', USA: '#a3e635' }
const DASHES: Record<Country, string> = { TUR: '', CHN: '8 4', EGY: '3 3', USA: '10 3 2 3' }
const format = (n: number | null, digits = 2) => n === null ? 'Veri yok' : n.toLocaleString('tr-TR', { maximumFractionDigits: digits })
const selectClass = 'rounded border border-electric/30 bg-[#0B1026] px-2 py-1.5 text-xs text-ice'

export function EmissionsChart({ data, changes, focusYear }: { data: EmissionsResult; changes: boolean; focusYear: number }) {
  // Grafik kapsayıcı genişliğinde 1:1 çizilir; dar ekranda yazılar küçülmez.
  const figure = useRef<HTMLElement>(null)
  const [width, setWidth] = useState(665)
  useEffect(() => {
    const element = figure.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => {
      const next = Math.round(entry.contentRect.width)
      if (next > 0) setWidth(Math.max(280, Math.min(665, next)))
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  const field = changes ? 'annual_change' : 'value'
  const values = data.countries.flatMap(c => c.points.flatMap(p => p[field] === null ? [] : [p[field]!]))
  const low = Math.min(0, ...values), high = Math.max(0, ...values)
  const span = high - low || 1
  const right = width - 40
  const x = (year: number) => 65 + (year-data.period.start_year)/(data.period.end_year-data.period.start_year)*(right-65)
  const y = (value: number) => 205-(value-low)/span*165
  return <figure ref={figure} className="mt-3">
    {!values.length ? <p>Seçili dönemde çizilecek veri yok.</p> : <svg viewBox={`0 0 ${width} 240`} role="img" aria-label={changes ? 'Ülkelerin yıllık CO₂ değişimleri' : 'Ülkelerin yıllık CO₂ değerleri'} className="w-full">
      <title>{`${data.period.start_year}–${data.period.end_year}: ${changes ? 'Yıllık mutlak değişim' : 'Yıllık CO₂'}`}</title>
      {[0, .25, .5, .75, 1].map(f => <g key={f}>
        <line x1="65" x2={right} y1={y(low+span*f)} y2={y(low+span*f)} stroke="#94a3b8" opacity=".2" />
        <text x="57" y={y(low+span*f)+4} textAnchor="end" fill="#94a3b8" fontSize="11">{format(low+span*f, 1)}</text>
      </g>)}
      <line x1={x(focusYear)} x2={x(focusYear)} y1="35" y2="205" stroke="#f8fafc" opacity=".3" strokeDasharray="2 4" />
      {data.countries.map(c => {
        let drawing = false
        const path = c.points.map(p => {
          const v = p[field]
          if (v === null) { drawing = false; return '' }
          const part = `${drawing ? 'L' : 'M'}${x(p.year)},${y(v)}`
          drawing = true
          return part
        }).join(' ')
        const selected = c.points.find(p => p.year === focusYear)
        const value = selected?.[field]
        return <g key={c.iso}>
          <path d={path} fill="none" stroke={COLORS[c.iso]} strokeWidth="2.5" strokeDasharray={DASHES[c.iso]} />
          {value !== null && value !== undefined && <circle cx={x(focusYear)} cy={y(value)} r="4" fill={COLORS[c.iso]}>
            <title>{`${c.name}: ${format(value, 3)}`}</title>
          </circle>}
        </g>
      })}
      <text x="65" y="228" fill="#94a3b8" fontSize="12">{data.period.start_year}</text>
      <text x={right} y="228" textAnchor="end" fill="#94a3b8" fontSize="12">{data.period.end_year}</text>
      <text x="65" y="19" fill="#f8fafc" fontSize="12">{data.metric === 'co2' ? 'Milyon ton CO₂' : 'Ton CO₂ / kişi'}{changes ? ' · önceki yıla göre fark' : ''}</text>
    </svg>}
    <figcaption className="flex flex-wrap gap-3 text-xs">
      {data.countries.map(c => <span key={c.iso} className="flex items-center gap-1">
        <svg width="28" height="10" aria-hidden="true"><path d="M0 5H28" stroke={COLORS[c.iso]} strokeWidth="2" strokeDasharray={DASHES[c.iso]} /></svg>{c.name}
      </span>)}
    </figcaption>
  </figure>
}

export function EmissionsPanel() {
  const selection = useCosmicStore(s => s.emissionsSelection)
  const setSelection = useCosmicStore(s => s.setEmissionsSelection)
  const setView = useCosmicStore(s => s.setActiveView)
  const openChat = useCosmicStore(s => s.openChat)
  const chatLoading = useCosmicStore(s => s.chat.isLoading)
  const [changes, setChanges] = useState(false)
  const [retry, setRetry] = useState(0)
  const [response, setResponse] = useState<{ key: string; data?: EmissionsResult; error?: string } | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const { focus_year: _focus, ...query } = selection
  const key = JSON.stringify(query)
  useEffect(() => { heading.current?.focus() }, [])
  useEffect(() => {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 20_000)
    let live = true
    // Eski yanıt `key` ile ayıklanır (bkz. aşağıdaki `data`/`error`); burada durumu sıfırlamaya gerek yok.
    fetchEmissions({ ...JSON.parse(key), focus_year: 2025 }, controller.signal)
      .then(data => { if (live) setResponse({ key, data }) })
      .catch(error => { if (live) setResponse({ key, error: controller.signal.aborted ? 'CO₂ isteği zaman aşımına uğradı.' : String(error.message ?? error) }) })
      .finally(() => clearTimeout(timeout))
    return () => { live = false; clearTimeout(timeout); controller.abort() }
  }, [key, retry])
  const data = response?.key === key ? response.data : undefined
  const error = response?.key === key ? response.error : undefined
  const years = Array.from({ length: 25 }, (_, i) => i+2001)
  return <section className="analysis-panel emissions-panel page-panel holo-panel" aria-labelledby="emissions-title" onKeyDown={e => { if (e.key === 'Escape') setView('home') }}>
    <header className="flex items-center gap-3 border-b border-electric/15 px-4 py-3">
      <div><h2 ref={heading} tabIndex={-1} id="emissions-title" className="text-sm text-cyan outline-none">Ülkeler arası CO₂ karşılaştırması</h2>
        <p className="mt-1 text-[11px] text-metal">OWID · Global Carbon Budget · Tarihsel emisyonlar</p></div>
      <button className="ml-auto rounded border border-electric/20 px-2 py-1 text-xs" onClick={() => setView('home')} aria-label="CO₂ panelini kapat">Kapat</button>
    </header>
    <div className="min-h-0 overflow-y-auto p-4">
      <div role="group" aria-label="Karşılaştırılacak ülkeler" className="flex flex-wrap gap-2">
        {(Object.keys(COUNTRY_NAMES) as Country[]).map(iso => {
          const active = selection.countries.includes(iso)
          return <button key={iso} aria-pressed={active} disabled={active && selection.countries.length === 1}
            className={`rounded border px-3 py-1.5 text-xs disabled:opacity-80 ${active ? 'border-cyan bg-cyan/10 text-ice' : 'border-metal/30 text-metal'}`}
            onClick={() => setSelection({ ...selection, countries: active ? selection.countries.filter(c => c !== iso) : [...selection.countries, iso] })}>{COUNTRY_NAMES[iso]}</button>
        })}
      </div>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-[11px] text-metal">Gösterge<select className={selectClass} value={selection.metric} onChange={e => setSelection({ ...selection, metric: e.target.value as 'co2' | 'co2_per_capita' })}>
          <option value="co2">Yıllık toplam CO₂</option><option value="co2_per_capita">Kişi başına CO₂</option></select></label>
        <label className="grid gap-1 text-[11px] text-metal">Başlangıç<select className={selectClass} value={selection.start_year} onChange={e => { const start = Number(e.target.value); setSelection({ ...selection, start_year: start, focus_year: Math.max(start, selection.focus_year) }) }}>
          {years.filter(y => y < selection.end_year).map(y => <option key={y}>{y}</option>)}</select></label>
        <label className="grid gap-1 text-[11px] text-metal">Bitiş<select className={selectClass} value={selection.end_year} onChange={e => { const end = Number(e.target.value); setSelection({ ...selection, end_year: end, focus_year: Math.min(end, selection.focus_year) }) }}>
          {years.filter(y => y > selection.start_year).map(y => <option key={y}>{y}</option>)}</select></label>
        <label className="grid gap-1 text-[11px] text-metal">İncelenen yıl<select className={selectClass} value={selection.focus_year} onChange={e => setSelection({ ...selection, focus_year: Number(e.target.value) })}>
          {years.filter(y => y >= selection.start_year && y <= selection.end_year).map(y => <option key={y}>{y}</option>)}</select></label>
        <button aria-pressed={changes} className={selectClass} onClick={() => setChanges(!changes)}>{changes ? 'Yıllık değişim ✓' : 'Yıllık değişimi göster'}</button>
      </div>
      {error ? <div role="alert" className="mt-4 text-sm text-amber-200">{error}<button className="ml-3 underline" onClick={() => setRetry(retry+1)}>Tekrar dene</button></div>
        : !data ? <p role="status" className="py-6 text-sm text-metal">CO₂ verileri yükleniyor…</p> : <>
          <EmissionsChart data={data} changes={changes} focusYear={selection.focus_year} />
          <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-xs">
            <caption className="mb-2 text-left text-metal">{selection.focus_year} · {data.metric === 'co2' ? 'Milyon ton CO₂' : 'Ton CO₂/kişi'}</caption>
            <thead><tr className="border-b border-metal/20"><th className="py-2">Ülke</th><th>Değer</th><th>Yıllık fark</th><th>Yıllık %</th><th>Dönem %</th></tr></thead>
            <tbody>{data.countries.map(c => { const p = c.points.find(v => v.year === selection.focus_year)!; return <tr key={c.iso} className="border-b border-metal/10">
              <th className="py-2 font-normal">{c.name}</th><td>{format(p.value, 3)}</td><td>{format(p.annual_change, 3)}</td><td>{p.annual_change_pct === null ? 'Hesaplanamadı' : format(p.annual_change_pct)}</td><td>{c.period_change_pct === null ? 'Hesaplanamadı' : format(c.period_change_pct)}</td>
            </tr> })}</tbody>
          </table></div>
          <p className="mt-2 text-[11px] text-metal">Dönem yüzdesi: {selection.start_year}–{selection.end_year}. Yıllık fark, incelenen yıl ile önceki yıl arasındadır. Ortak geçerli kapsam: {data.common_years.length} yıl.</p>
          <aside className="mt-3 rounded-lg border border-amber-400/25 bg-amber-400/[0.05] p-3 text-[11px] leading-relaxed text-amber-200/90">
            <strong className="block font-semibold text-amber-100">⚠️ Bilimsel Sınırlandırma ve Nedensellik Uyarısı:</strong>
            Ülke düzeyindeki CO₂ emisyonları makroekonomik ve ulusal toprak toplamıdır (OWID / Global Carbon Budget).
            Bu veriler yerel meteoroloji veya istasyon gözlemleriyle (Ankara, Antalya vb.) anlık nedensel (sebep-sonuç) ilişki içinde doğrudan eşlenemez.
            Sera gazları küresel atmosferde birikirken yerel hava olayları atmosferik dolaşım örüntüleriyle şekillenir.
            Kişi başına düşen değer bir bireyin doğrudan ayak izi değil, ülke toplamının nüfusa oranıdır.
          </aside>
          {data.countries.filter(c => c.missing_years.length).map(c => <p key={c.iso} className="mt-2 text-xs text-amber-200">{c.name}: eksik yıllar {c.missing_years.join(', ')}. Boşluklar doldurulmadı.</p>)}
          <button disabled={chatLoading} className="mt-4 rounded border border-cyan/50 px-3 py-2 text-xs text-cyan disabled:opacity-50" onClick={() => { openChat(); void sendChatMessage('Seçili ülkelerin CO₂ grafiğini ve incelenen yıldaki değişimleri gerçek bulgulara dayanarak karşılaştır. Toplam ve kişi başına göstergeleri karıştırma.') }}>ASTRA ile bu seçimi yorumla</button>
          <ReductionTable countries={selection.countries} year={selection.focus_year} metric={selection.metric} />
          <aside className="mt-4 space-y-2 rounded border border-electric/20 p-3 text-[11px] leading-relaxed text-metal">
            <p>{data.definition}</p><p>{data.notes.join(' ')}</p>
            <p>Bu veri NASA çalışma alanlarından ayrıdır. Kişi başına değer bir kişinin bireysel karbon ayak izi değildir.</p>
            <a className="text-cyan underline" href="https://catalog.ourworldindata.org/emissions/owid_co2/readme.md" target="_blank" rel="noreferrer">OWID veri tanımları ve kaynaklar</a>
            {data.provenance.sources?.['owid_co2.csv'] && <p>Kaynak dosya güncellemesi: {data.provenance.sources['owid_co2.csv'].last_modified ?? 'Belirtilmedi'}</p>}
          </aside>
        </>}
    </div>
  </section>
}
