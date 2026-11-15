import { describe, expect, it } from 'vitest'
import { getViewFromPath, VIEW_TO_PATH } from './useUrlSync'
import type { ActiveView } from '../store/types'

describe('useUrlSync routing logic', () => {
  it('correctly maps URL paths to ActiveView', () => {
    expect(getViewFromPath('/')).toBe('home')
    expect(getViewFromPath('/explore')).toBe('explore')
    expect(getViewFromPath('/regions')).toBe('data')
    expect(getViewFromPath('/data')).toBe('data')
    expect(getViewFromPath('/co2')).toBe('emissions')
    expect(getViewFromPath('/emissions')).toBe('emissions')
    expect(getViewFromPath('/findings')).toBe('discoveries')
    expect(getViewFromPath('/discoveries')).toBe('discoveries')
    expect(getViewFromPath('/astra')).toBe('astra')
    expect(getViewFromPath('/about')).toBe('about')
    expect(getViewFromPath('/future')).toBe('future')
  })

  it('handles trailing slashes gracefully', () => {
    expect(getViewFromPath('/regions/')).toBe('data')
    expect(getViewFromPath('/findings/')).toBe('discoveries')
    expect(getViewFromPath('/co2/')).toBe('emissions')
    expect(getViewFromPath('/future/')).toBe('future')
  })

  it('falls back to home for unknown paths', () => {
    expect(getViewFromPath('/unknown-random-path')).toBe('home')
    expect(getViewFromPath('')).toBe('home')
  })

  it('has bidirectional mappings for all ActiveView items', () => {
    const views: ActiveView[] = [
      'home',
      'explore',
      'data',
      'emissions',
      'discoveries',
      'astra',
      'about',
      'future',
    ]

    for (const view of views) {
      const path = VIEW_TO_PATH[view]
      expect(path).toBeDefined()
      expect(getViewFromPath(path)).toBe(view)
    }
  })
})
