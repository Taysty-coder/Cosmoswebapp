import { fetchAnalysis, fetchComparison } from './api'
import type { AnalysisState, Comparison, SiteAnalysis } from './types'

export interface LoaderDeps {
  fetchAnalysis: (site: string, signal: AbortSignal) => Promise<SiteAnalysis>
  fetchComparison: (siteA: string, siteB: string, signal: AbortSignal) => Promise<Comparison>
  /** Sonucu store'a yazar. */
  apply: (state: AnalysisState) => void
}

export const IDLE_ANALYSIS: AnalysisState = { status: 'idle', error: null, result: null, comparison: null }

/**
 * Seçime göre analizi yükler. Her çağrı bir öncekini iptal eder ve sıra numarası alır;
 * geç dönen eski yanıt (iptal edilememiş olsa bile) yenisinin üzerine yazamaz.
 */
export function createAnalysisLoader(deps: LoaderDeps) {
  let sequence = 0
  let controller: AbortController | null = null

  return {
    async load(siteId: string | null, compareId: string | null): Promise<void> {
      const current = ++sequence
      controller?.abort()
      controller = null
      if (!siteId) {
        deps.apply(IDLE_ANALYSIS)
        return
      }
      const own = new AbortController()
      controller = own
      deps.apply({ ...IDLE_ANALYSIS, status: 'loading' })
      try {
        const next: AnalysisState = compareId
          ? await deps.fetchComparison(siteId, compareId, own.signal).then((comparison) => (
            { status: 'ready', error: null, result: comparison.a, comparison }))
          : await deps.fetchAnalysis(siteId, own.signal).then((result) => (
            { status: 'ready', error: null, result, comparison: null }))
        if (current === sequence) deps.apply(next)
      } catch (error) {
        if (current !== sequence) return
        deps.apply({ ...IDLE_ANALYSIS, status: 'error',
          error: error instanceof Error && error.name !== 'AbortError' ? error.message
            : 'Analiz yüklenemedi. Lütfen tekrar deneyin.' })
      }
    },
  }
}

export const defaultLoaderDeps = { fetchAnalysis, fetchComparison }
