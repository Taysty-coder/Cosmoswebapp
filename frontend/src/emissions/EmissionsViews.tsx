import { useEffect, useRef, useState } from 'react'
import { formatCo2, type Country, type EmissionsResult, type EmissionsSelection } from './types'

const COUNTRY_COLORS: Record<Country, string> = { TUR: '#22d3ee', CHN: '#fbbf24', EGY: '#c4b5fd', USA: '#a3e635' }
const DASHES: Record<Country, string> = { TUR: '', CHN: '8 4', EGY: '3 3', USA: '10 3 2 3' }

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
        <text x="57" y={y(low+span*f)+4} textAnchor="end" fill="#94a3b8" fontSize="11">{formatCo2(low+span*f, 1)}</text>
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
          <path d={path} fill="none" stroke={COUNTRY_COLORS[c.iso]} strokeWidth="2.5" strokeDasharray={DASHES[c.iso]} />
          {value !== null && value !== undefined && <circle cx={x(focusYear)} cy={y(value)} r="4" fill={COUNTRY_COLORS[c.iso]}>
            <title>{`${c.name}: ${formatCo2(value, 3)}`}</title>
          </circle>}
        </g>
      })}
      <text x="65" y="228" fill="#94a3b8" fontSize="12">{data.period.start_year}</text>
      <text x={right} y="228" textAnchor="end" fill="#94a3b8" fontSize="12">{data.period.end_year}</text>
      <text x="65" y="19" fill="#f8fafc" fontSize="12">{data.metric === 'co2' ? 'Milyon ton CO₂' : 'Ton CO₂ / kişi'}{changes ? ' · önceki yıla göre fark' : ''}</text>
    </svg>}
    <figcaption className="flex flex-wrap gap-3 text-xs">
      {data.countries.map(c => <span key={c.iso} className="flex items-center gap-1">
        <svg width="28" height="10" aria-hidden="true"><path d="M0 5H28" stroke={COUNTRY_COLORS[c.iso]} strokeWidth="2" strokeDasharray={DASHES[c.iso]} /></svg>{c.name}
      </span>)}
    </figcaption>
  </figure>
}

/** İncelenen yıl için ülke tablosu. Sayılar `/api/emissions/comparisons` yanıtındandır. */
export function EmissionsTable({ data, selection }: { data: EmissionsResult; selection: EmissionsSelection }) {
  return <>
    <div className="overflow-x-auto"><table className="w-full text-left text-xs">
      <caption className="mb-2 text-left text-metal">{selection.focus_year} · {data.metric === 'co2' ? 'Milyon ton CO₂' : 'Ton CO₂/kişi'}</caption>
      <thead><tr className="border-b border-metal/20"><th className="py-2">Ülke</th><th>Değer</th><th>Yıllık fark</th><th>Yıllık %</th><th>Dönem %</th></tr></thead>
      <tbody>{data.countries.map(c => { const p = c.points.find(v => v.year === selection.focus_year); return <tr key={c.iso} className="border-b border-metal/10">
        <th className="py-2 font-normal">{c.name}</th><td>{formatCo2(p?.value ?? null, 3)}</td><td>{formatCo2(p?.annual_change ?? null, 3)}</td>
        <td>{p?.annual_change_pct == null ? 'Hesaplanamadı' : formatCo2(p.annual_change_pct)}</td><td>{c.period_change_pct === null ? 'Hesaplanamadı' : formatCo2(c.period_change_pct)}</td>
      </tr> })}</tbody>
    </table></div>
    <p className="mt-2 text-[11px] text-metal">Dönem yüzdesi: {selection.start_year}–{selection.end_year}. Yıllık fark, incelenen yıl ile önceki yıl arasındadır. Ortak geçerli kapsam: {data.common_years.length} yıl.</p>
    {data.countries.filter(c => c.missing_years.length).map(c => <p key={c.iso} className="mt-2 text-xs text-amber-200">{c.name}: eksik yıllar {c.missing_years.join(', ')}. Boşluklar doldurulmadı.</p>)}
  </>
}

/** Kaynak, tanım ve nedensellik sınırları. */
export function EmissionsNotes({ data }: { data: EmissionsResult }) {
  return <>
    <aside className="mt-3 rounded-lg border border-amber-400/25 bg-amber-400/[0.05] p-3 text-[11px] leading-relaxed text-amber-200/90">
      <strong className="block font-semibold text-amber-100">⚠️ Bilimsel Sınırlandırma ve Nedensellik Uyarısı:</strong>
      Ülke düzeyindeki CO₂ emisyonları makroekonomik ve ulusal toprak toplamıdır (OWID / Global Carbon Budget).
      Bu veriler yerel meteoroloji veya istasyon gözlemleriyle (Ankara, Antalya vb.) anlık nedensel (sebep-sonuç) ilişki içinde doğrudan eşlenemez.
      Sera gazları küresel atmosferde birikirken yerel hava olayları atmosferik dolaşım örüntüleriyle şekillenir.
      Kişi başına düşen değer bir bireyin doğrudan ayak izi değil, ülke toplamının nüfusa oranıdır.
    </aside>
    <aside className="mt-3 space-y-2 rounded border border-electric/20 p-3 text-[11px] leading-relaxed text-metal">
      <p>{data.definition}</p><p>{data.notes.join(' ')}</p>
      <p>Bu veri NASA çalışma alanlarından ayrıdır. Kişi başına değer bir kişinin bireysel karbon ayak izi değildir.</p>
      <a className="text-cyan underline" href="https://catalog.ourworldindata.org/emissions/owid_co2/readme.md" target="_blank" rel="noreferrer">OWID veri tanımları ve kaynaklar</a>
      {data.provenance.sources?.['owid_co2.csv'] && <p>Kaynak dosya güncellemesi: {data.provenance.sources['owid_co2.csv'].last_modified ?? 'Belirtilmedi'}</p>}
    </aside>
  </>
}
