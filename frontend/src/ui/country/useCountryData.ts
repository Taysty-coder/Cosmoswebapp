import { useEffect, useState } from 'react'
import { fetchEmissions, type EmissionsResult, type EmissionsSelection } from '../../emissions/types'
import { fetchCountryCatalog, fetchProjections, type ProjectionsResult } from '../../future/types'
import { useCosmicStore } from '../../store/useCosmicStore'

/** Bir isteğin durumu. Eski yanıt `key` ile ayıklanır; seçim değişince yüklenme görünür. */
export interface Remote<T> {
  data?: T
  error?: string
  retry: () => void
}

const TIMEOUT_MS = 20_000

function useRemote<T>(key: string, enabled: boolean, load: (signal: AbortSignal) => Promise<T>, timeoutMessage: string): Remote<T> {
  const [attempt, setAttempt] = useState(0)
  const [response, setResponse] = useState<{ key: string; data?: T; error?: string } | null>(null)
  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS)
    let live = true
    load(controller.signal)
      .then((data) => { if (live) setResponse({ key, data }) })
      .catch((error) => {
        if (live) setResponse({ key, error: controller.signal.aborted ? timeoutMessage : String(error?.message ?? error) })
      })
      .finally(() => clearTimeout(timeout))
    return () => { live = false; clearTimeout(timeout); controller.abort() }
    // `load` her render'da yeniden kurulur; isteği yalnızca anahtar ve deneme belirler.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled, attempt])
  const current = response?.key === key ? response : null
  return { data: current?.data, error: current?.error, retry: () => setAttempt((n) => n + 1) }
}

export interface CountryData {
  /** Yıllık toplam CO₂ (kartın ilk satırı ve "co2" göstergesi). */
  co2: Remote<EmissionsResult>
  /** Kişi başına CO₂ (kartın ikinci satırı ve "co2_per_capita" göstergesi). */
  perCapita: Remote<EmissionsResult>
  /** Seçili senaryonun model projeksiyonları. */
  projections: Remote<ProjectionsResult>
}

/**
 * Ülke şeridi ve alt sayfası için tek veri kaynağı: iki CO₂ göstergesi ve projeksiyonlar.
 * Tüm sayılar backend'den gelir; burada hesap yapılmaz.
 */
export function useCountryData(enabled: boolean): CountryData {
  const emissions = useCosmicStore((state) => state.emissionsSelection)
  const future = useCosmicStore((state) => state.futureSelection)
  const query = (metric: EmissionsSelection['metric']) =>
    JSON.stringify({ countries: emissions.countries, start_year: emissions.start_year, end_year: emissions.end_year, metric })
  const co2Key = query('co2')
  const perCapitaKey = query('co2_per_capita')
  const projectionKey = JSON.stringify({ countries: future.countries, scenarios: [future.scenario] })
  const timeout = 'CO₂ isteği zaman aşımına uğradı.'

  // `focus_year` isteğe girmez (fetchEmissions onu gövdeden çıkarır); incelenen yıl yalnızca görünümdür.
  const co2 = useRemote(co2Key, enabled, (signal) => fetchEmissions({ ...JSON.parse(co2Key), focus_year: 2025 }, signal), timeout)
  const perCapita = useRemote(perCapitaKey, enabled, (signal) => fetchEmissions({ ...JSON.parse(perCapitaKey), focus_year: 2025 }, signal), timeout)
  const projections = useRemote(projectionKey, enabled, (signal) => fetchProjections(JSON.parse(projectionKey), signal), 'Projeksiyon isteği zaman aşımına uğradı.')
  return { co2, perCapita, projections }
}

/** Ülke işaretleri için örnek kutu listesini bir kez yükler (ülke görünümüne ilk girişte). */
export function useCountryCatalog(enabled: boolean): () => void {
  const status = useCosmicStore((state) => state.countryCatalogStatus)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!enabled) return
    const { countryCatalogStatus, setCountryCatalogStatus, setCountryCatalog } = useCosmicStore.getState()
    if (countryCatalogStatus === 'ready' || countryCatalogStatus === 'loading') return
    const controller = new AbortController()
    setCountryCatalogStatus('loading')
    fetchCountryCatalog(controller.signal)
      .then(setCountryCatalog)
      .catch(() => { if (!controller.signal.aborted) setCountryCatalogStatus('error') })
    return () => {
      controller.abort()
      if (useCosmicStore.getState().countryCatalogStatus === 'loading') setCountryCatalogStatus('idle')
    }
  }, [enabled, attempt])
  return () => {
    if (status === 'error') useCosmicStore.getState().setCountryCatalogStatus('idle')
    setAttempt((n) => n + 1)
  }
}
