import { beforeEach, describe, expect, it, vi } from 'vitest'
import { initialState, useCosmicStore } from '../store/useCosmicStore'
import { executeCommand, executeCommands } from './executor'

const SITES = [
  { id: 'ankara-golbasi', name: 'Ankara', latitude: 39.65, longitude: 32.7, description: '' },
  { id: 'trabzon-ic', name: 'Trabzon', latitude: 40.93, longitude: 39.7, description: '' },
]
const SUGGESTION = { action: 'show_analysis', site: 'ankara-golbasi', compareSite: null, variable: null,
  label: 'Ankara alanını incele', reason: null }

beforeEach(() => {
  useCosmicStore.setState(initialState)
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

describe('executeCommand', () => {
  it('focus_planet kamerayı hedefe odaklar', () => {
    const result = executeCommand({ action: 'focus_planet', target: 'mars' })
    expect(result.ok).toBe(true)
    expect(useCosmicStore.getState().focusedBody).toBe('mars')
    expect(useCosmicStore.getState().cameraMode).toBe('focus')
  })

  it('compare_bodies karşılaştırma moduna geçer', () => {
    const result = executeCommand({ action: 'compare_bodies', targets: ['earth', 'mars'] })
    expect(result.ok).toBe(true)
    const state = useCosmicStore.getState()
    expect(state.compareTargets).toEqual(['earth', 'mars'])
    expect(state.cameraMode).toBe('compare')
    expect(state.activePanel).toBe('compare')
  })

  it('open_panel paneli açar', () => {
    expect(executeCommand({ action: 'open_panel', panel: 'info' }).ok).toBe(true)
    expect(useCosmicStore.getState().activePanel).toBe('info')
  })

  it('show_dataset veri bağlamını günceller', () => {
    expect(executeCommand({ action: 'show_dataset', id: 'mars-temperature' }).ok).toBe(true)
    const state = useCosmicStore.getState()
    expect(state.dataContext.activeDatasetId).toBe('mars-temperature')
    expect(state.activePanel).toBe('data')
  })

  it('show_analysis alanı, karşılaştırma alanını ve değişkeni birlikte seçer', () => {
    useCosmicStore.getState().setSites(SITES)
    expect(executeCommand({ ...SUGGESTION, compareSite: 'trabzon-ic', variable: 'NDVI' }).ok).toBe(true)
    let state = useCosmicStore.getState()
    expect([state.selectedSiteId, state.compareSiteId, state.variable, state.compareMode, state.analysisPanelOpen])
      .toEqual(['ankara-golbasi', 'trabzon-ic', 'NDVI', true, true])
    // Tek alanlı öneri karşılaştırmayı kapatır; değişken verilmemişse seçili değişken korunur.
    expect(executeCommand({ ...SUGGESTION, site: 'trabzon-ic' }).ok).toBe(true)
    state = useCosmicStore.getState()
    expect([state.selectedSiteId, state.compareSiteId, state.variable, state.compareMode])
      .toEqual(['trabzon-ic', null, 'NDVI', false])
  })

  it('show_analysis bilinmeyen alanla hiçbir şeyi değiştirmez', () => {
    useCosmicStore.getState().setSites(SITES)
    const before = useCosmicStore.getState()
    executeCommand({ ...SUGGESTION, site: 'bilinmeyen-alan' })
    executeCommand({ ...SUGGESTION, compareSite: 'bilinmeyen-alan' })
    expect(useCosmicStore.getState()).toEqual(before)
    expect(before.selectedSiteId).toBeNull()
  })

  it.each([
    ['aynı alanla karşılaştırma', { ...SUGGESTION, compareSite: 'ankara-golbasi' }],
    ['bilinmeyen değişken', { ...SUGGESTION, variable: 'LST' }],
    ['sayı içeren gerekçe', { ...SUGGESTION, reason: 'Sıcaklık 2 kat arttı.' }],
    ['bozuk alan kimliği', { ...SUGGESTION, site: '../etc/passwd' }],
    ['etiketsiz öneri', { ...SUGGESTION, label: '' }],
    ['listede olmayan komut', { action: 'run_code', code: 'alert(1)' }],
    ['bilinmeyen gök cismi', { action: 'focus_planet', target: 'pluto-x' }],
    ['eksik alan', { action: 'focus_planet' }],
    ['fazladan alan', { action: 'focus_planet', target: 'mars', extra: true }],
    ['tek hedefli karşılaştırma', { action: 'compare_bodies', targets: ['earth'] }],
    ['aynı cisim iki kez', { action: 'compare_bodies', targets: ['mars', 'mars'] }],
    ['bilinmeyen panel', { action: 'open_panel', panel: 'admin' }],
    ['bozuk veri seti kimliği', { action: 'show_dataset', id: '../etc/passwd' }],
    ['nesne olmayan girdi', 'focus_planet mars'],
    ['null', null],
  ])('%s reddedilir ve store değişmez', (_label, input) => {
    const before = useCosmicStore.getState()
    const result = executeCommand(input)
    expect(result.ok).toBe(false)
    expect(useCosmicStore.getState()).toBe(before)
  })
})

describe('executeCommands', () => {
  it('geçersiz komutu atlar, geçerli olanları çalıştırır', () => {
    const results = executeCommands([
      { action: 'focus_planet', target: 'saturn' },
      { action: 'delete_everything' },
      { action: 'open_panel', panel: 'info' },
    ])
    expect(results.map((r) => r.ok)).toEqual([true, false, true])
    expect(useCosmicStore.getState().focusedBody).toBe('saturn')
    expect(useCosmicStore.getState().activePanel).toBe('info')
  })

  it('dizi olmayan girdiyi reddeder', () => {
    expect(executeCommands({ action: 'focus_planet', target: 'mars' })[0].ok).toBe(false)
    expect(useCosmicStore.getState().focusedBody).toBe('earth')
  })
})
