import { useCosmicStore } from '../../store/useCosmicStore'
import { CountryRail } from './CountryRail'
import { CountrySheet } from './CountrySheet'
import { useCountryCatalog, useCountryData } from './useCountryData'

/**
 * "Ülkeler" görünümü (`emissions` = /co2, `future` = /future): sol şerit ve alt sayfa aynı
 * veriyi paylaşır. Dünya'daki ülke işaretleri örnek kutu listesini store'dan okur.
 */
export function CountryView() {
  const enabled = useCosmicStore((state) => state.activeView === 'emissions' || state.activeView === 'future')
  useCountryCatalog(enabled)
  const data = useCountryData(enabled)
  if (!enabled) return null
  return (
    <>
      <CountryRail data={data} />
      <CountrySheet data={data} />
    </>
  )
}
