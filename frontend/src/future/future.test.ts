import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildChatContext } from '../api/chat'
import { initialState, useCosmicStore } from '../store/useCosmicStore'
import { DEFAULT_FUTURE, fetchProjections, segments, type ProjectionPoint, type ProjectionsResult } from './types'

// Sentetik sayılar; NASA sonucu değildir.
const ok = (year: number, median: number): ProjectionPoint =>
  ({ year, status: 'ok', median, low: median - 1, high: median + 1, n_models: 5, models: [] })
const none = (year: number): ProjectionPoint =>
  ({ year, status: 'insufficient_data', median: null, low: null, high: null, n_models: 2, models: [] })
const data = {
  variable: 'tas', unit: '°C', min_models: 3, reference: { start_year: 1995, end_year: 2014 },
  models: ['A'], scenario_years: [2030, 2040, 2050], scenario_labels: { ssp245: 'SSP2-4.5' }, method: '', notes: [],
  source: { title: 'NEX', url: 'https://example.org' }, provenance: {},
  countries: [{
    iso: 'TUR', name: 'Türkiye', status: 'ok', reference_models: [], excluded_models: ['MIROC6'],
    box: { west: 32, south: 39, east: 33, north: 40, label: 'İç Anadolu', note: 'Ülke içi örnek alan; ülke ortalaması değildir.' },
    historical: [ok(1995, 0), ok(1996, 0.2)], scenarios: { ssp245: [ok(2030, 1), none(2040), ok(2050, 3)] },
  }],
} as ProjectionsResult

describe('future lab', () => {
  beforeEach(() => useCosmicStore.setState(initialState))
  afterEach(() => vi.unstubAllGlobals())

  it('sends the projection selection instead of site or CO₂ context', () => {
    useCosmicStore.setState({ selectedSiteId: 'ankara-golbasi' })
    useCosmicStore.getState().setActiveView('future')
    const context = buildChatContext(useCosmicStore.getState())
    expect(context.future).toEqual(DEFAULT_FUTURE)
    expect(context.site).toBeNull()
    expect(context.emissions).toBeUndefined()
    useCosmicStore.getState().setActiveView('emissions')
    expect(buildChatContext(useCosmicStore.getState()).future).toBeUndefined()
  })

  it('rejects empty, duplicate, unknown-scenario and unprepared-year selections', () => {
    for (const selection of [
      { ...DEFAULT_FUTURE, countries: [] }, { ...DEFAULT_FUTURE, countries: ['TUR', 'TUR'] },
      { ...DEFAULT_FUTURE, scenario: 'ssp585' }, { ...DEFAULT_FUTURE, year: 2051 },
    ]) {
      useCosmicStore.getState().setFutureSelection(selection as typeof DEFAULT_FUTURE)
      expect(useCosmicStore.getState().futureSelection).toEqual(DEFAULT_FUTURE)
    }
    useCosmicStore.getState().setFutureSelection({ countries: ['EGY'], scenario: 'ssp370', year: 2100 })
    expect(useCosmicStore.getState().futureSelection.scenario).toBe('ssp370')
  })

  it('never draws across a year without a result', () => {
    const parts = segments(data.countries[0].scenarios.ssp245)
    expect(parts.map((part) => part.map((p) => p.year))).toEqual([[2030], [2050]])
    expect(segments([none(2030), none(2040)])).toEqual([])
  })

  it('requests only countries and scenarios and rejects malformed responses', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ...data, countries: [{ iso: 'TUR' }] }) }))
    await expect(fetchProjections({ countries: ['TUR'], scenarios: ['ssp245'] }, new AbortController().signal)).rejects.toThrow()
    expect(JSON.parse(vi.mocked(fetch).mock.calls[0][1]?.body as string)).toEqual({ countries: ['TUR'], scenarios: ['ssp245'] })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 503 }))
    await expect(fetchProjections({ countries: ['TUR'], scenarios: ['ssp245'] }, new AbortController().signal)).rejects.toThrow('503')
  })
})
