import { describe, expect, it } from 'vitest'
import { resolvePhase } from './astraPresence'

const idle = { docked: false, moving: false, isLoading: false, hasStreamText: false }

describe('resolvePhase', () => {
  it('boşta: panel kapalıyken ve açıkken', () => {
    expect(resolvePhase(idle)).toBe('collapsed_idle')
    expect(resolvePhase({ ...idle, docked: true })).toBe('expanded_idle')
  })

  it('geçiş sürerken açılıyor ya da kapanıyor', () => {
    expect(resolvePhase({ ...idle, docked: true, moving: true })).toBe('opening')
    expect(resolvePhase({ ...idle, moving: true })).toBe('closing')
  })

  it('istek sürerken: metin gelene kadar düşünüyor, sonra yanıtlıyor', () => {
    expect(resolvePhase({ ...idle, docked: true, isLoading: true })).toBe('thinking')
    expect(resolvePhase({ ...idle, docked: true, isLoading: true, hasStreamText: true })).toBe('responding')
    // Küçük kartta da aynı durumlar geçerlidir.
    expect(resolvePhase({ ...idle, isLoading: true })).toBe('thinking')
  })

  it('geçiş, yükleme durumundan önce gelir', () => {
    expect(resolvePhase({ docked: true, moving: true, isLoading: true, hasStreamText: true })).toBe('opening')
  })
})
