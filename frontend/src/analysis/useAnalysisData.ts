import { useCallback, useEffect, useMemo, useState } from 'react'
import { useCosmicStore } from '../store/useCosmicStore'
import { fetchSites } from './api'
import { createAnalysisLoader, defaultLoaderDeps } from './loader'

/**
 * Çalışma alanlarını bir kez yükler ve seçim değiştikçe analizi yeniler.
 * Uygulama düzeyinde bir kez çağrılır; sonuçlar ortak store'a yazılır.
 */
export function useAnalysisData() {
  const selectedSiteId = useCosmicStore((state) => state.selectedSiteId)
  const compareSiteId = useCosmicStore((state) => state.compareSiteId)
  const [sitesAttempt, setSitesAttempt] = useState(0)
  const [analysisAttempt, setAnalysisAttempt] = useState(0)

  const loader = useMemo(
    () => createAnalysisLoader({ ...defaultLoaderDeps, apply: (analysis) => useCosmicStore.getState().setAnalysis(analysis) }),
    [],
  )

  useEffect(() => {
    const controller = new AbortController()
    const store = useCosmicStore.getState()
    store.setSitesStatus('loading')
    fetchSites(controller.signal).then(
      (sites) => useCosmicStore.getState().setSites(sites),
      () => {
        if (!controller.signal.aborted) useCosmicStore.getState().setSitesStatus('error')
      },
    )
    return () => controller.abort()
  }, [sitesAttempt])

  useEffect(() => {
    void loader.load(selectedSiteId, compareSiteId)
  }, [loader, selectedSiteId, compareSiteId, analysisAttempt])

  return {
    retrySites: useCallback(() => setSitesAttempt((n) => n + 1), []),
    retryAnalysis: useCallback(() => setAnalysisAttempt((n) => n + 1), []),
  }
}
