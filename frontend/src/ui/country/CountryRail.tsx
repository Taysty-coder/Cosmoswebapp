import { useEffect, useRef } from 'react'
import { COUNTRY_NAMES, type Country } from '../../emissions/types'
import { useCosmicStore } from '../../store/useCosmicStore'
import { chip, chipOff, chipOn } from '../site/siteUi'
import { CountryCard } from './CountryCard'
import type { CountryData } from './useCountryData'

const ORDER = Object.keys(COUNTRY_NAMES) as Country[]

/**
 * Ülke görünümlerinin sol şeridi: dört ülke düğmesi (çoklu seçim; CO₂ ve projeksiyon
 * seçimleri birlikte değişir) ve seçili her ülke için bir kart. Dünya'daki ülke
 * işaretine tıklamak aynı seçimi yapar (toggleCountry).
 */
export function CountryRail({ data }: { data: CountryData }) {
  const emissions = useCosmicStore((state) => state.emissionsSelection)
  const future = useCosmicStore((state) => state.futureSelection)
  const toggleCountry = useCosmicStore((state) => state.toggleCountry)
  const setCountrySheet = useCosmicStore((state) => state.setCountrySheet)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus() }, [])

  const selected = ORDER.filter((iso) => emissions.countries.includes(iso))

  return (
    <section className="analysis-panel side-strip holo-panel" aria-labelledby="country-rail-title" data-intro-ui>
      <header className="flex items-center gap-3 border-b border-electric/15 px-4 py-2.5">
        <h2 id="country-rail-title" ref={heading} tabIndex={-1} className="font-mono text-xs tracking-[0.3em] text-cyan uppercase outline-none">
          Ülke Karşılaştırmaları
        </h2>
        <span className="font-mono text-[10px] text-metal">{selected.length}/{ORDER.length} seçili</span>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        <div role="group" aria-label="Ülkeler (çoklu seçim)" className="flex flex-wrap gap-1.5">
          {ORDER.map((iso) => {
            const active = selected.includes(iso)
            return (
              <button
                key={iso} type="button" aria-pressed={active} disabled={active && selected.length === 1}
                title={active && selected.length === 1 ? 'En az bir ülke seçili kalmalı' : undefined}
                onClick={() => toggleCountry(iso)} className={`${chip} disabled:opacity-80 ${active ? chipOn : chipOff}`}
              >
                {COUNTRY_NAMES[iso]}
              </button>
            )
          })}
        </div>

        <div className="mt-3">
          {selected.map((iso) => (
            <CountryCard
              key={iso} iso={iso} name={COUNTRY_NAMES[iso]} data={data}
              focusYear={emissions.focus_year} startYear={emissions.start_year} endYear={emissions.end_year}
              scenario={future.scenario} projectionYear={future.year}
              onOpenChart={() => setCountrySheet('chart')} onOpenTable={() => setCountrySheet('table')}
            />
          ))}
        </div>

        <p className="mt-3 text-[10.5px] leading-relaxed text-metal">
          Kaynak: OWID · Global Carbon Budget (ülke toplamı CO₂) · NASA NEX-GDDP-CMIP6 (ülke içi örnek kutuda model projeksiyonu).
          Bu veriler NASA çalışma alanı analizlerinden ayrıdır.
        </p>
      </div>
    </section>
  )
}
