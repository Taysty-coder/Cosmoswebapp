import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Site } from '../analysis/types'
import { initialState, useCosmicStore } from '../store/useCosmicStore'
import { ChatMessages } from './ChatMessages'
import { HoloChat } from './HoloChat'
import { SuggestionChips } from './SuggestionChips'

// Sunucu render'ında zustand başlangıç durumunu okur; testlerde kanca güncel durumu okusun.
vi.mock('../store/useCosmicStore', async (importOriginal) => {
  const real = await importOriginal<typeof import('../store/useCosmicStore')>()
  const store = real.useCosmicStore
  const hook = <T,>(selector: (state: ReturnType<typeof store.getState>) => T) => selector(store.getState())
  return { ...real, useCosmicStore: Object.assign(hook, store) }
})

const SITES: Site[] = [
  { id: 'ankara', name: 'Ankara (Gölbaşı güneyi)', latitude: 39.65, longitude: 32.7, description: '' },
  { id: 'trabzon', name: 'Trabzon (iç kesim)', latitude: 40.93, longitude: 39.7, description: '' },
]
const labels = (html: string) => [...html.matchAll(/aria-label="ASTRA önerisi: ([^"]+)"/g)].map((match) => match[1])
const chat = (messages: Partial<ReturnType<typeof useCosmicStore.getState>['chat']>) =>
  useCosmicStore.setState({ chat: { ...initialState.chat, ...messages } })

beforeEach(() => useCosmicStore.setState({ ...initialState, sites: SITES }))

describe('SuggestionChips', () => {
  it('seçim yokken üç genel soru gösterir', () => {
    const html = renderToStaticMarkup(<SuggestionChips variant="chat" />)
    expect(labels(html)).toHaveLength(3)
    expect(html).toContain('Neyi araştırmak istersin?')
  })

  it('alan seçilince öneriler o alana göre yenilenir', () => {
    useCosmicStore.setState({ activeView: 'explore', selectedSiteId: 'ankara' })
    const one = labels(renderToStaticMarkup(<SuggestionChips variant="chat" />))
    expect(one).toHaveLength(3)
    expect(one.every((label) => label.includes('Ankara'))).toBe(true)

    useCosmicStore.setState({ compareSiteId: 'trabzon' })
    const two = labels(renderToStaticMarkup(<SuggestionChips variant="chat" />))
    expect(two[0]).toContain('Ankara (Gölbaşı güneyi) ile Trabzon (iç kesim)')
    expect(two).not.toEqual(one)
  })

  it('ülke görünümünde seçili ülkeleri sorar', () => {
    useCosmicStore.setState({ activeView: 'emissions' })
    expect(labels(renderToStaticMarkup(<SuggestionChips variant="compact" />))[0]).toContain('Türkiye, Çin, Mısır, ABD')
    useCosmicStore.getState().toggleCountry('CHN')
    expect(labels(renderToStaticMarkup(<SuggestionChips variant="compact" />))[0]).toContain('Türkiye, Mısır, ABD')
  })

  it('ASTRA yanıt hazırlarken devre dışıdır', () => {
    chat({ isLoading: true })
    const html = renderToStaticMarkup(<SuggestionChips variant="chat" />)
    expect(html.match(/disabled=""/g)).toHaveLength(3)
  })
})

describe('sohbette öneriler', () => {
  it('karşılamadan hemen sonra görünür', () => {
    const html = renderToStaticMarkup(<ChatMessages />)
    expect(html.indexOf('Merhaba, ben ASTRA')).toBeLessThan(html.indexOf('Neyi araştırmak istersin?'))
    expect(labels(html)).toHaveLength(3)
  })

  it('yanıttan sonra yeniden görünür; ASTRA kendi öneri kartını verdiyse ya da yanıt sürerken görünmez', () => {
    const answer = { id: 'a1', role: 'assistant' as const, text: 'Yanıt', status: 'complete' as const, createdAt: 2 }
    const user = { id: 'u1', role: 'user' as const, text: 'Soru', status: 'complete' as const, createdAt: 1 }
    chat({ messages: [user, answer] })
    expect(labels(renderToStaticMarkup(<ChatMessages />))).toHaveLength(3)

    chat({ messages: [user, { ...answer, commands: [{ action: 'show_analysis', site: 'ankara', compareSite: null, variable: 'T2M', label: 'Ankara', reason: '' }] }] })
    expect(labels(renderToStaticMarkup(<ChatMessages />))).toHaveLength(0)

    chat({ messages: [user, answer], isLoading: true })
    expect(labels(renderToStaticMarkup(<ChatMessages />))).toHaveLength(0)
  })

  it('küçük sohbette de üç öneri görünür', () => {
    const html = renderToStaticMarkup(<HoloChat />)
    expect(html).toContain('data-mode="collapsed"')
    expect(labels(html)).toHaveLength(3)
  })
})
