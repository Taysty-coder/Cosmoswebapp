import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { initialState, useCosmicStore } from '../store/useCosmicStore'
import { executeCommand } from '../commands/executor'
import { buildChatContext, fixYearRanges, sendChatMessage, streamChat, withEarlierFindings } from './chat'
import type { ChatRequest } from './types'
import type { ChatMessage } from '../store/types'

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
  it.each(['observation', 'outlook'])('keeps %s evidence attached to the completed answer', async (kind) => {
    const evidence = { id: `${kind}:bursa-nilufer:T2M`, kind, title: 'Bursa (Nilüfer)', summary: 'Veriye bağlı değerlendirme.' }
    mockStream(event('text', { delta: `Değerlendirme [${evidence.id}].` }) + event('commands', { commands: [] }) +
      event('findings', { findings: [evidence] }) + event('sources', { sources: [] }))
    await sendChatMessage('Nilüfer için geleceği değerlendir.')
    const answer = useCosmicStore.getState().chat.messages[1]
    expect(answer.status).toBe('complete')
    expect(answer.findings).toEqual([evidence])
  })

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

  it('uses a supported chat context when AURA opens in fullscreen', async () => {
    useCosmicStore.getState().setActiveView('astra')
    mockStream(event('text', { delta: 'Merhaba!' }) + ending)
    await sendChatMessage('Merhaba')
    const body = JSON.parse(vi.mocked(fetch).mock.calls[0][1]?.body as string)
    expect(body.context.activeView).toBe('home')
    expect(useCosmicStore.getState().chat.messages[1].status).toBe('complete')
  })

  it.each(['emissions', 'future'] as const)('preserves %s context through fullscreen and restores its view', (view) => {
    useCosmicStore.setState({ selectedSiteId: 'ankara-golbasi', activeView: view, countrySheet: view === 'future' ? 'projection' : 'chart' })
    useCosmicStore.getState().setChatFullscreen(true)
    useCosmicStore.getState().setActiveView('astra')
    const context = buildChatContext(useCosmicStore.getState())
    expect(context.activeView).toBe(view)
    expect(context.site).toBeNull()
    expect(view === 'future' ? context.future : context.emissions).toBeTruthy()
    useCosmicStore.getState().setChatFullscreen(false)
    expect(useCosmicStore.getState().activeView).toBe(view)
    expect(useCosmicStore.getState().countrySheet).toBe(view === 'future' ? 'projection' : 'chart')
  })

  it('restores the regional chart after closing fullscreen AURA', () => {
    useCosmicStore.setState({ selectedSiteId: 'ankara-golbasi', activeView: 'data', siteSheet: 'chart' })
    useCosmicStore.getState().setActiveView('astra')
    expect(buildChatContext(useCosmicStore.getState()).site).toBe('ankara-golbasi')
    useCosmicStore.getState().closeChat()
    expect(useCosmicStore.getState().activeView).toBe('data')
    expect(useCosmicStore.getState().siteSheet).toBe('chart')
    expect(useCosmicStore.getState().analysisPanelOpen).toBe(true)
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

describe('withEarlierFindings', () => {
  const other = { id: 'trend:trabzon-ic:T2M', kind: 'trend' as const, title: 'Sıcaklık eğilimi · Trabzon', summary: '+0,68 °C/10 yıl' }
  const earlier: ChatMessage[] = [
    { id: 'u1', role: 'user', text: 'Ankara?', status: 'complete', createdAt: 1 },
    { id: 'a1', role: 'assistant', text: 'x', status: 'complete', createdAt: 2, findings: [finding as typeof other, other] },
  ]

  it('önceki turda hesaplanmış ve yanıtta atıf yapılan bulguyu ekler', () => {
    const merged = withEarlierFindings(`Ankara ısınıyor [${finding.id}].`, [], earlier)
    expect(merged.map((item) => item.id)).toEqual([finding.id])
  })

  it('atıf yapılmayan ya da hiç hesaplanmamış kimliği eklemez', () => {
    expect(withEarlierFindings('Atıf yok. [trend:uydurma:T2M]', [], earlier)).toEqual([])
  })

  it('bu turun bulgusunu korur, virgüllü atıfları çözer', () => {
    const merged = withEarlierFindings(`[${finding.id}, ${other.id}]`, [other], earlier)
    expect(merged.map((item) => item.id)).toEqual([other.id, finding.id])
  })
})

describe('fixYearRanges', () => {
  const co2 = { id: 'emissions:TUR:co2:2001:2025:2025', kind: 'emissions' as const, title: 'CO₂ · Türkiye',
    summary: 'Türkiye, 2025: 485,938 milyon ton CO₂. 2001–2025 dönem değişimi %+123,62.' }

  it('bulgudaki dönemle aynı yılla başlayan yanlış aralığı düzeltir', () => {
    expect(fixYearRanges('2001–2005 dönemi genelinde ve 2001–2001 aralığında', [co2]))
      .toBe('2001–2025 dönemi genelinde ve 2001–2025 aralığında')
    expect(fixYearRanges('Dört ülke için 2001–2001 ile 2001–2025 dönemine ait veriler', [co2]))
      .toBe('Dört ülke için 2001–2025 dönemine ait veriler')
    expect(fixYearRanges('2001-2005 döneminde', [co2])).toBe('2001-2025 döneminde')
  })

  it('doğru, ilgisiz ya da belirsiz aralığa ve bulgusuz yanıta dokunmaz', () => {
    expect(fixYearRanges('2001–2025 ve 2019–2025', [co2])).toBe('2001–2025 ve 2019–2025')
    expect(fixYearRanges('2001–2005', [])).toBe('2001–2005')
    const other = { ...co2, id: 'x', summary: '2001–2018 ortalaması' }
    expect(fixYearRanges('2001–2005', [co2, other])).toBe('2001–2005')
    // Atıf yapılan bulgu tek aralık veriyorsa, diğer bulgulardaki aralıklar belirsizlik yaratmaz.
    expect(fixYearRanges(`2001–2001 döneminde artış [${co2.id}]`, [co2, other])).toBe(`2001–2025 döneminde artış [${co2.id}]`)
    expect(fixYearRanges('2001–2010 dönemi için ayrı bulgu yok.', [co2], '2001-2010 arasında ne oldu?')).toBe('2001–2010 dönemi için ayrı bulgu yok.')
  })
})

describe('sendChatMessage yıl düzeltmesi', () => {
  it('tamamlanan yanıttaki yanlış dönemi kanıttaki dönemle değiştirir', async () => {
    const co2 = { id: 'emissions:TUR:co2:2001:2025:2025', kind: 'emissions', title: 'CO₂ · Türkiye', summary: '2001–2025 dönem değişimi %+123,62.' }
    mockStream(
      event('text', { delta: '2001–20' }) + event('text', { delta: '05 dönemi [emissions:TUR:co2:2001:2025:2025]' }) +
      event('commands', { commands: [] }) + event('findings', { findings: [co2] }) + event('sources', { sources: [] }))
    await sendChatMessage('Türkiye?')
    expect(useCosmicStore.getState().chat.messages.at(-1)?.text).toBe('2001–2025 dönemi [emissions:TUR:co2:2001:2025:2025]')
  })
})
