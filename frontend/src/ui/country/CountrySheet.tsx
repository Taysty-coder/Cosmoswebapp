import { useState, type KeyboardEvent, type ReactNode } from 'react'
import { EmissionsChart, EmissionsNotes, EmissionsTable } from '../../emissions/EmissionsViews'
import { ReductionTable } from '../../emissions/ReductionTable'
import type { EmissionsSelection } from '../../emissions/types'
import { ProjectionView } from '../../future/ProjectionView'
import { SCENARIOS, SCENARIO_NOTES, SCENARIO_YEARS, type Scenario } from '../../future/types'
import { useCosmicStore } from '../../store/useCosmicStore'
import type { CountrySheet as SheetTab } from '../../store/types'
import { ErrorBox, Loading } from '../site/states'
import type { CountryData } from './useCountryData'

const TABS: { id: SheetTab; label: string }[] = [
  { id: 'chart', label: 'Grafik' },
  { id: 'table', label: 'Tablo' },
  { id: 'reduction', label: 'Azaltım' },
  { id: 'projection', label: 'Projeksiyon' },
]
const YEARS = Array.from({ length: 25 }, (_, i) => i + 2001)
const tab = 'border-b-2 px-2 py-1.5 font-mono text-[11px] tracking-wider uppercase transition-colors'
const selectClass = 'rounded border border-electric/30 bg-[#0B1026] px-1.5 py-1 text-xs text-ice'
const labelClass = 'flex items-center gap-1.5 text-[11px] text-metal'

/** CO₂ sekmelerinin seçicileri: gösterge, dönem ve incelenen yıl (tek satır). */
function EmissionsControls({ changes, onChanges, showChanges }: { changes: boolean; onChanges: (v: boolean) => void; showChanges: boolean }) {
  const selection = useCosmicStore((state) => state.emissionsSelection)
  const setSelection = useCosmicStore((state) => state.setEmissionsSelection)
  const update = (patch: Partial<EmissionsSelection>) => setSelection({ ...selection, ...patch })
  return (
    <>
      <label className={labelClass}>Gösterge
        <select className={selectClass} value={selection.metric} onChange={(e) => update({ metric: e.target.value as EmissionsSelection['metric'] })}>
          <option value="co2">Yıllık toplam CO₂</option><option value="co2_per_capita">Kişi başına CO₂</option>
        </select>
      </label>
      <label className={labelClass}>Başlangıç
        <select className={selectClass} value={selection.start_year} onChange={(e) => { const start = Number(e.target.value); update({ start_year: start, focus_year: Math.max(start, selection.focus_year) }) }}>
          {YEARS.filter((y) => y < selection.end_year).map((y) => <option key={y}>{y}</option>)}
        </select>
      </label>
      <label className={labelClass}>Bitiş
        <select className={selectClass} value={selection.end_year} onChange={(e) => { const end = Number(e.target.value); update({ end_year: end, focus_year: Math.min(end, selection.focus_year) }) }}>
          {YEARS.filter((y) => y > selection.start_year).map((y) => <option key={y}>{y}</option>)}
        </select>
      </label>
      <label className={labelClass}>İncelenen yıl
        <select className={selectClass} value={selection.focus_year} onChange={(e) => update({ focus_year: Number(e.target.value) })}>
          {YEARS.filter((y) => y >= selection.start_year && y <= selection.end_year).map((y) => <option key={y}>{y}</option>)}
        </select>
      </label>
      {showChanges && (
        <button type="button" aria-pressed={changes} className={selectClass} onClick={() => onChanges(!changes)}>
          {changes ? 'Yıllık değişim ✓' : 'Yıllık değişimi göster'}
        </button>
      )}
    </>
  )
}

/** Projeksiyon sekmesinin seçicileri: senaryo ve yıl. */
function ProjectionControls() {
  const selection = useCosmicStore((state) => state.futureSelection)
  const setSelection = useCosmicStore((state) => state.setFutureSelection)
  return (
    <>
      <label className={labelClass}>Senaryo
        <select className={selectClass} value={selection.scenario} onChange={(e) => setSelection({ ...selection, scenario: e.target.value as Scenario })}>
          {(Object.keys(SCENARIOS) as Scenario[]).map((s) => <option key={s} value={s}>{SCENARIOS[s]} · {SCENARIO_NOTES[s]}</option>)}
        </select>
      </label>
      <label className={labelClass}>Projeksiyon yılı
        <select className={selectClass} value={selection.year} onChange={(e) => setSelection({ ...selection, year: Number(e.target.value) })}>
          {SCENARIO_YEARS.map((y) => <option key={y}>{y}</option>)}
        </select>
      </label>
    </>
  )
}

/**
 * Ülke kartının alt sayfası: Grafik · Tablo · Azaltım · Projeksiyon. Eski CO₂ ve Gelecek
 * Laboratuvarı sayfalarının içeriği buradadır; varsayılan kapalıdır.
 */
export function CountrySheet({ data }: { data: CountryData }) {
  const sheet = useCosmicStore((state) => state.countrySheet)
  const setSheet = useCosmicStore((state) => state.setCountrySheet)
  const emissions = useCosmicStore((state) => state.emissionsSelection)
  const future = useCosmicStore((state) => state.futureSelection)
  const [changes, setChanges] = useState(false)

  if (sheet === null) return null

  const metricData = emissions.metric === 'co2' ? data.co2 : data.perCapita
  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && !event.defaultPrevented) {
      event.preventDefault()
      setSheet(null)
    }
  }

  const emissionsBody = (body: (d: NonNullable<typeof metricData.data>) => ReactNode) =>
    metricData.error ? <ErrorBox message={metricData.error} onRetry={metricData.retry} title="Veri alınamadı" />
      : !metricData.data ? <Loading label="CO₂ verileri yükleniyor…" />
      : body(metricData.data)

  return (
    <section className="site-sheet holo-panel" aria-label="Ülke grafikleri ve tabloları" onKeyDown={handleKeyDown}>
      <header className="flex items-center gap-2 border-b border-electric/15 px-4">
        <div role="tablist" aria-label="Alt sayfa" className="flex gap-2">
          {TABS.map((t) => (
            <button
              key={t.id} type="button" role="tab" aria-selected={sheet === t.id} onClick={() => setSheet(t.id)}
              className={`${tab} ${sheet === t.id ? 'border-cyan text-cyan' : 'border-transparent text-metal hover:text-ice'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <button
          type="button" onClick={() => setSheet(null)} aria-label="Alt sayfayı kapat" title="Kapat"
          className="ml-auto grid size-7 place-items-center rounded-md text-metal transition-colors hover:bg-ice/10 hover:text-ice"
        >
          <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <path d="M5 5l10 10M15 5L5 15" strokeLinecap="round" />
          </svg>
        </button>
      </header>
      <div role="group" aria-label="Seçiciler" className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-electric/10 px-4 py-2">
        {sheet === 'projection'
          ? <ProjectionControls />
          : <EmissionsControls changes={changes} onChanges={setChanges} showChanges={sheet === 'chart'} />}
      </div>

      <div className="@container min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {sheet === 'chart' && emissionsBody((d) => <>
          <EmissionsChart data={d} changes={changes} focusYear={emissions.focus_year} />
        </>)}
        {sheet === 'table' && emissionsBody((d) => <>
          <EmissionsTable data={d} selection={emissions} />
          <EmissionsNotes data={d} />
        </>)}
        {sheet === 'reduction' && (
          <ReductionTable countries={emissions.countries} year={emissions.focus_year} metric={emissions.metric} />
        )}
        {sheet === 'projection' && (
          data.projections.error ? <ErrorBox message={data.projections.error} onRetry={data.projections.retry} title="Veri alınamadı" />
            : !data.projections.data ? <Loading label="Projeksiyonlar yükleniyor…" />
            : <>
              <ProjectionView data={data.projections.data} selection={future} />
            </>
        )}
      </div>
    </section>
  )
}
