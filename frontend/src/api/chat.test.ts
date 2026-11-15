import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { initialState, useCosmicStore } from '../store/useCosmicStore'
import { executeCommand } from '../commands/executor'
import { sendChatMessage, streamChat } from './chat'
import type { ChatRequest } from './types'

const request: ChatRequest = { message: 'Mars?', history: [], context: { focusedBody: 'earth', activeView: 'home', chart: null, site: null, compareSite: null, variable: null, analysis: null } }
const event = (type: string, payload: object) => `event: ${type}\ndata: ${JSON.stringify({ type, ...payload })}\n\n`
const ending = event('commands', { commands: [] }) + event('findings', { findings: [] }) + event('sources', { sources: [] })
const sites = [
  { id: 'ankara-golbasi', name: 'Ankara', latitude: 39.65, longitude: 32.7, description: '' },
  { id: 'trabzon-ic', name: 'Trabzon', latitude: 40.93, longitude: 39.7, description: '' },
]
const finding = { id: 'trend:ankara-golbasi:T2M', kind: 'trend', title: 'Sıcaklık eğilimi · Ankara', summary: '+0,66 °C/10 yıl' }
const suggestion = { action: 'show_analysis', site: 'ankara-golbasi', compareSite: 'trabzon-ic', variable: 'PRECTOTCORR',
  label: 'Ankara ile Trabzon alanlarını karşılaştır · Yağış', reason: 'Yağış eğilimleri ayrışıyor.' }

function mockStream(text: string, bytewise = false) {
  const bytes = new TextEncoder().encode(text)
  const stream = new ReadableStream({ start(controller) {
    if (bytewise) for (const byte of bytes) controller.enqueue(Uint8Array.of(byte))
    else controller.enqueue(bytes)
    controller.close()
  } })
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(stream, { headers: { 'Content-Type': 'text/event-stream' } })))
}

beforeEach(() => useCosmicStore.setState(initialState))
afterEach(() => vi.unstubAllGlobals())

describe('ASTRA streaming', () => {
  it('parses UTF-8 and SSE frames split at arbitrary byte boundaries', async () => {
    mockStream((event('text', { delta: 'Dünya 🌍' }) + ending).replaceAll('\n', '\r\n'), true)
    const result = []
    for await (const item of streamChat(request, new AbortController().signal)) result.push(item)
    expect(result[0]).toEqual({ type: 'text', delta: 'Dünya 🌍' })
    expect(result).toHaveLength(4)
  })

  it('sends store context, renders text and records validated commands without executing them', async () => {
    useCosmicStore.getState().setActiveView('explore')
    mockStream(event('text', { delta: 'Mars isteği kaydedildi.' }) +
      event('commands', { commands: [{ action: 'focus_planet', target: 'mars' }] }) +
      event('findings', { findings: [] }) +
      event('sources', { sources: [{ title: 'Mars', kind: 'sample', url: 'https://science.nasa.gov/mars/' }] }))
    await sendChatMessage('Mars’a git')
    const state = useCosmicStore.getState()
    expect(state.focusedBody).toBe('earth')
    expect(state.cameraMode).toBe('overview')
    expect(state.chat.pendingCommands).toEqual([{ action: 'focus_planet', target: 'mars' }])
    expect(state.chat.messages[1].sources?.[0].kind).toBe('sample')
    const body = JSON.parse(vi.mocked(fetch).mock.calls[0][1]?.body as string)
    expect(body.context).toEqual({ focusedBody: 'earth', activeView: 'explore', chart: null, site: null, compareSite: null, variable: null, analysis: null })
    expect(state.chat.isLoading).toBe(false)
  })

  it.each([
    ['premature EOF', event('text', { delta: 'Partial' })],
    ['invalid command', event('text', { delta: 'Partial' }) + event('commands', { commands: [{ action: 'run_code' }] }) + event('findings', { findings: [] }) + event('sources', { sources: [] })],
    ['suggestion with a number in its reason', event('text', { delta: 'Partial' }) + event('commands', { commands: [{ ...suggestion, reason: '2 kat arttı' }] }) + event('findings', { findings: [] }) + event('sources', { sources: [] })],
    ['suggestion comparing a site with itself', event('text', { delta: 'Partial' }) + event('commands', { commands: [{ ...suggestion, compareSite: 'ankara-golbasi' }] }) + event('findings', { findings: [] }) + event('sources', { sources: [] })],
    ['missing findings event', event('text', { delta: 'Partial' }) + event('commands', { commands: [] }) + event('sources', { sources: [] })],
    ['finding with an extra field', event('text', { delta: 'Partial' }) + event('commands', { commands: [] }) + event('findings', { findings: [{ ...finding, html: '<b>x</b>' }] }) + event('sources', { sources: [] })],
    ['provider error', event('text', { delta: 'Partial' }) + event('error', { code: 'quota_exceeded', message: 'Kota doldu.' })],
    ['missing final sources', event('text', { delta: 'Partial' }) + event('commands', { commands: [{ action: 'focus_planet', target: 'mars' }] })],
    ['bad source URL', event('text', { delta: 'Partial' }) + event('commands', { commands: [] }) + event('findings', { findings: [] }) + event('sources', { sources: [{ title: 'bad', kind: 'sample', url: 'javascript:alert(1)' }] })],
  ])('shows failure for %s and never records partial commands', async (_label, data) => {
    mockStream(data)
    await sendChatMessage('Mars?')
    const state = useCosmicStore.getState()
    expect(state.chat.error).toBeTruthy()
    expect(state.chat.messages[1].status).toBe('error')
    expect(state.chat.pendingCommands).toEqual([])
    expect(state.chat.isLoading).toBe(false)
  })

  it('stores findings and suggestions; a suggestion runs only when executed by the user', async () => {
    useCosmicStore.getState().setSites(sites)
    mockStream(event('text', { delta: `Isınma var [${finding.id}].` }) + event('commands', { commands: [suggestion] }) +
      event('findings', { findings: [finding] }) +
      event('sources', { sources: [{ title: 'NASA POWER', kind: 'nasa', url: 'https://power.larc.nasa.gov/' }] }))
    await sendChatMessage('Ankara nasıl değişti?')
    let state = useCosmicStore.getState()
    const answer = state.chat.messages[1]
    expect(answer.status).toBe('complete')
    expect(answer.findings).toEqual([finding])
    expect(answer.commands).toEqual([suggestion])
    expect(state.selectedSiteId).toBeNull()
    expect(state.analysisPanelOpen).toBe(false)
    expect(executeCommand(answer.commands![0]).ok).toBe(true)
    state = useCosmicStore.getState()
    expect([state.selectedSiteId, state.compareSiteId, state.variable]).toEqual(['ankara-golbasi', 'trabzon-ic', 'PRECTOTCORR'])
    expect(state.compareMode).toBe(true)
    expect(state.analysisPanelOpen).toBe(true)
  })

  it('shows a clear network error without demo replies', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    await sendChatMessage('Mars?')
    expect(useCosmicStore.getState().chat.error).toContain('bağlanılamadı')
    expect(useCosmicStore.getState().chat.messages[1].text).toBe('')
  })

  it('accepts computed relationship findings in the chat stream', async () => {
    const relation = { id: 'relationship:ankara-golbasi:T2M:NDVI', kind: 'relationship',
      title: 'Sıcaklık ↔ NDVI', summary: 'r = 0,123; 82 ortak ay. Betimleyici ilişki.' }
    mockStream(event('text', { delta: 'Hesaplanan ilişki.' }) + event('commands', { commands: [] }) +
      event('findings', { findings: [relation] }) + event('sources', { sources: [] }))
    await sendChatMessage('Sıcaklık ve NDVI ilişkisi nedir?')
    const answer = useCosmicStore.getState().chat.messages[1]
    expect(answer.status).toBe('complete')
    expect(answer.findings).toEqual([relation])
  })

  it('excludes failed turns and includes successful turns in history', async () => {
    mockStream(event('error', { code: 'timeout', message: 'timeout' }))
    await sendChatMessage('failed')
    mockStream(event('text', { delta: 'Answer' }) + ending)
    await sendChatMessage('successful')
    mockStream(event('text', { delta: 'Next answer' }) + ending)
    await sendChatMessage('follow-up')
    const body = JSON.parse(vi.mocked(fetch).mock.calls[0][1]?.body as string)
    expect(body.history).toEqual([{ role: 'user', text: 'successful' }, { role: 'assistant', text: 'Answer' }])
  })
})
