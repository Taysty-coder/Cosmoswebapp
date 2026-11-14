import { beforeEach, describe, expect, it } from 'vitest'
import { buildChatContext } from '../api/chat'
import { initialState, useCosmicStore } from '../store/useCosmicStore'
import { formatP, formatPercent, formatSigned } from './format'
import { angleBetween, azimuth, rotationToAzimuth, siteLocalVector } from './geo'
import { createAnalysisLoader } from './loader'
import type { AnalysisState, Comparison, Site, SiteAnalysis } from './types'

const site = (id: string): Site => ({ id, name: id, latitude: 39, longitude: 33, description: '' })

function analysisFor(id: string): SiteAnalysis {
  const variable = (name: 'T2M' | 'PRECTOTCORR' | 'NDVI') => ({
    variable: name, label: name, unit: '°C', unit_note: '', source: 'test', data_kind: 'reanalysis' as const,
    resolution: '', coverage: { expected_months: 300, valid_months: 300, first_valid: '2001-01', last_valid: '2025-12' },
    anomaly: { id: `anomaly:${id}:${name}`, status: 'ok' as const, unit: '°C', reference: { start_year: 2001, end_year: 2020 }, points: [] },
    annual: [],
    trend: { id: `trend:${id}:${name}`, status: 'ok' as const, unit: '°C/10 yıl', method: 'm', source: 'test' },
  })
  return {
    site: site(id), period: { start_year: 2001, end_year: 2025 }, reference: { start_year: 2001, end_year: 2020 },
    variables: { T2M: variable('T2M'), PRECTOTCORR: variable('PRECTOTCORR'), NDVI: variable('NDVI') },
    fingerprint: { id: `fingerprint:${id}`, features: [
      { id: `rate:${id}:high_temperature`, key: 'high_temperature', kind: 'rate', label: 'x', unit: 'oran', status: 'ok' },
    ] },
    notes: [],
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('analysis loader', () => {
  it('ignores a slow earlier response that returns after a newer selection', async () => {
    const states: AnalysisState[] = []
    const pending = new Map<string, ReturnType<typeof deferred<SiteAnalysis>>>()
    const signals = new Map<string, AbortSignal>()
    const loader = createAnalysisLoader({
      fetchAnalysis: (id, signal) => {
        signals.set(id, signal)
        pending.set(id, deferred<SiteAnalysis>())
        return pending.get(id)!.promise
      },
      fetchComparison: () => Promise.reject(new Error('unused')),
      apply: (state) => states.push(state),
    })
    const first = loader.load('a', null)
    const second = loader.load('b', null)
    expect(signals.get('a')!.aborted).toBe(true)
    pending.get('b')!.resolve(analysisFor('b'))
    await second
    pending.get('a')!.resolve(analysisFor('a')) // iptal edilemeyen eski yanıt geç döner
    await first
    expect(states.at(-1)?.status).toBe('ready')
    expect(states.at(-1)?.result?.site.id).toBe('b')
    expect(states.filter((state) => state.result?.site.id === 'a')).toHaveLength(0)
  })

  it('reports errors only for the current request and resets when nothing is selected', async () => {
    const states: AnalysisState[] = []
    const failing = deferred<SiteAnalysis>()
    const loader = createAnalysisLoader({
      fetchAnalysis: (id) => (id === 'a' ? failing.promise : Promise.reject(new Error('Backend’e bağlanılamadı.'))),
      fetchComparison: () => Promise.reject(new Error('unused')),
      apply: (state) => states.push(state),
    })
    const stale = loader.load('a', null)
    await loader.load('b', null)
    expect(states.at(-1)).toMatchObject({ status: 'error', error: 'Backend’e bağlanılamadı.', result: null })
    failing.reject(new Error('eski hata'))
    await stale
    expect(states.at(-1)?.error).toBe('Backend’e bağlanılamadı.')
    await loader.load(null, null)
    expect(states.at(-1)).toMatchObject({ status: 'idle', result: null })
  })

  it('loads a comparison when two sites are selected', async () => {
    const states: AnalysisState[] = []
    const comparison = { id: 'compare:a:b', same_site: false, period: { start_year: 2001, end_year: 2025 },
      reference: { start_year: 2001, end_year: 2020 }, a: analysisFor('a'), b: analysisFor('b'), features: [], notes: [] } as Comparison
    const loader = createAnalysisLoader({
      fetchAnalysis: () => Promise.reject(new Error('unused')),
      fetchComparison: () => Promise.resolve(comparison),
      apply: (state) => states.push(state),
    })
    await loader.load('a', 'b')
    expect(states.map((state) => state.status)).toEqual(['loading', 'ready'])
    expect(states.at(-1)?.result?.site.id).toBe('a')
    expect(states.at(-1)?.comparison?.b.site.id).toBe('b')
  })
})

describe('site selection in the store', () => {
  beforeEach(() => useCosmicStore.setState({ ...initialState, sites: [site('a'), site('b'), site('c')], sitesStatus: 'ready' }))

  it('selects a primary site, then a second site only in compare mode', () => {
    const store = useCosmicStore.getState()
    store.selectSite('a')
    store.selectSite('b')
    expect(useCosmicStore.getState()).toMatchObject({ selectedSiteId: 'b', compareSiteId: null, analysisPanelOpen: true })
    store.setCompareMode(true)
    store.selectSite('b') // A alanına yeniden tıklamak bir şey değiştirmez
    store.selectSite('c')
    expect(useCosmicStore.getState()).toMatchObject({ selectedSiteId: 'b', compareSiteId: 'c' })
    store.setCompareMode(false)
    expect(useCosmicStore.getState().compareSiteId).toBeNull()
    store.selectSite('bilinmeyen')
    expect(useCosmicStore.getState().selectedSiteId).toBe('b')
    store.closeAnalysisPanel()
    expect(useCosmicStore.getState()).toMatchObject({ selectedSiteId: null, compareMode: false, analysisPanelOpen: false })
  })

  it('sends site, variable and finding ids as ASTRA context', () => {
    expect(buildChatContext(useCosmicStore.getState())).toMatchObject({ site: null, variable: null, analysis: null })
    const store = useCosmicStore.getState()
    store.selectSite('a')
    store.setVariable('PRECTOTCORR')
    store.setAnalysis({ status: 'ready', error: null, result: analysisFor('a'), comparison: null })
    const context = buildChatContext(useCosmicStore.getState())
    expect(context).toMatchObject({ site: 'a', compareSite: null, variable: 'PRECTOTCORR' })
    expect(context.analysis).toMatchObject({ periodStart: 2001, periodEnd: 2025, referenceStart: 2001, referenceEnd: 2020 })
    expect(context.analysis?.findingIds).toEqual(['anomaly:a:PRECTOTCORR', 'trend:a:PRECTOTCORR', 'rate:a:high_temperature'])
    // Seçim değişti ama eski sonuç hâlâ store'daysa bağlama eklenmez.
    store.selectSite('b')
    expect(buildChatContext(useCosmicStore.getState())).toMatchObject({ site: 'b', analysis: null })
  })
})

describe('geo and formatting helpers', () => {
  it('maps latitude and longitude onto the textured sphere', () => {
    const close = (a: number[], b: number[]) => a.forEach((value, i) => expect(value).toBeCloseTo(b[i], 6))
    close(siteLocalVector(0, 0), [1, 0, 0])
    close(siteLocalVector(0, 90), [0, 0, -1])
    close(siteLocalVector(90, 0), [0, 1, 0])
    expect(angleBetween(siteLocalVector(0, 0), siteLocalVector(0, 90))).toBeCloseTo(Math.PI / 2, 6)
  })

  it('rotates the Earth the short way to bring a site to the target azimuth', () => {
    const local = siteLocalVector(39.65, 32.7)
    for (const current of [-1.9, 4.5, 40]) {
      const rotation = rotationToAzimuth(local, -0.45, current)
      expect(Math.abs(rotation - current)).toBeLessThanOrEqual(Math.PI + 1e-9)
      const rotated = azimuth(local) + rotation
      expect(Math.cos(rotated - -0.45)).toBeCloseTo(1, 6)
    }
  })

  it('formats signed numbers, percentages and p-values in Turkish', () => {
    expect(formatSigned(0.634, 2)).toBe('+0,63')
    expect(formatSigned(-0.275, 2)).toBe('−0,28')
    expect(formatSigned(-0.001, 2)).toBe('0,00')
    expect(formatPercent(0.51667)).toBe('%51,7')
    expect(formatP(0.00017)).toBe('p < 0,001')
    expect(formatP(0.0585)).toBe('p = 0,059')
  })
})
