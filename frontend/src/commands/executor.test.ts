import { beforeEach, describe, expect, it, vi } from 'vitest'
import { initialState, useCosmicStore } from '../store/useCosmicStore'
import { executeCommand, executeCommands } from './executor'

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

  it.each([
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
