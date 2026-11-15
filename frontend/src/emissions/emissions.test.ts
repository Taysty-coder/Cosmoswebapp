import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { initialState, useCosmicStore } from '../store/useCosmicStore'
import { buildChatContext } from '../api/chat'
import { DEFAULT_EMISSIONS, fetchEmissions, type EmissionsResult } from './types'
import { EmissionsChart } from './EmissionsPanel'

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
