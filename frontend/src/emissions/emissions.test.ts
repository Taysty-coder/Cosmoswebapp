import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { initialState, useCosmicStore } from '../store/useCosmicStore'
import { buildChatContext } from '../api/chat'
import { DEFAULT_EMISSIONS, fetchEmissions, fetchReductions, type EmissionsResult, type ReductionsResult } from './types'
import { EmissionsChart } from './EmissionsViews'
import { ReductionView } from './ReductionTable'

describe('country selection and graph', () => {
  beforeEach(() => useCosmicStore.setState(initialState))
  afterEach(() => vi.unstubAllGlobals())
  it('sends country context instead of stale NASA site context', () => {
    useCosmicStore.setState({ selectedSiteId: 'ankara-golbasi' })
    useCosmicStore.getState().setActiveView('emissions')
    const context = buildChatContext(useCosmicStore.getState())
    expect(context.emissions).toEqual(DEFAULT_EMISSIONS)
    expect(context.site).toBeNull()
    expect(context.analysis).toBeNull()
    useCosmicStore.getState().setActiveView('data')
    expect(buildChatContext(useCosmicStore.getState()).emissions).toBeUndefined()
  })
  it('does not accept empty, duplicate or invalid periods', () => {
    for (const selection of [
      { ...DEFAULT_EMISSIONS, countries: [] },
      { ...DEFAULT_EMISSIONS, start_year: 2025 },
      { ...DEFAULT_EMISSIONS, focus_year: 1999 },
      { ...DEFAULT_EMISSIONS, countries: ['TUR','TUR'] as const },
    ]) {
      useCosmicStore.getState().setEmissionsSelection({ ...selection, countries: [...selection.countries] })
      expect(useCosmicStore.getState().emissionsSelection).toEqual(DEFAULT_EMISSIONS)
    }
  })
  it('omits focus year from the comparison API request and propagates errors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 503 }))
    await expect(fetchEmissions(DEFAULT_EMISSIONS, new AbortController().signal)).rejects.toThrow('503')
    const body = JSON.parse(vi.mocked(fetch).mock.calls[0][1]?.body as string)
    expect(body.focus_year).toBeUndefined()
    expect(body.countries).toEqual(['TUR','CHN','EGY','USA'])
  })
  it('breaks paths across missing years instead of interpolating', () => {
    const data = { period: { start_year:2001,end_year:2003 }, metric:'co2', countries:[{
      iso:'TUR',name:'Türkiye',points:[
        {year:2001,value:1},{year:2002,value:null},{year:2003,value:3},
      ],
    }] } as EmissionsResult
    const html = renderToStaticMarkup(createElement(EmissionsChart, { data, changes:false, focusYear:2003 }))
    expect(html).toContain('M65,150  M625,40')
    expect(html).toContain('Milyon ton CO₂')
  })
})

describe('reduction scenario', () => {
  afterEach(() => vi.unstubAllGlobals())
  const data: ReductionsResult = { metric: 'co2', unit: 'million tonnes (Mt)', year: 2020, percents: [10, 20, 30],
    method: '', notes: ['Sıcaklık veya iklim etkisi hesaplanmaz.'], countries: [
      { iso: 'TUR', name: 'Türkiye', value: 200, status: 'ok', scenarios: [
        { percent: 10, reduced: 20, remaining: 180 }, { percent: 20, reduced: 40, remaining: 160 }, { percent: 30, reduced: 60, remaining: 140 }] },
      { iso: 'EGY', name: 'Mısır', value: null, status: 'insufficient_data', scenarios: [] }] }
  it('shows backend numbers and never invents a scenario for a missing year', () => {
    const html = renderToStaticMarkup(createElement(ReductionView, { data }))
    expect(html).toContain('−20 → 180')
    expect(html).toContain('−60 → 140')
    expect(html).toContain('Veri yok; senaryo üretilmedi.')
    expect(html).toContain('Sıcaklık veya iklim etkisi hesaplanmaz.')
  })
  it('requests the focus year and rejects malformed responses', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ...data, countries: [{ iso: 'TUR' }] }) }))
    await expect(fetchReductions({ countries: ['TUR'], year: 2020, metric: 'co2' }, new AbortController().signal)).rejects.toThrow()
    expect(JSON.parse(vi.mocked(fetch).mock.calls[0][1]?.body as string)).toEqual({ countries: ['TUR'], year: 2020, metric: 'co2' })
  })
})
