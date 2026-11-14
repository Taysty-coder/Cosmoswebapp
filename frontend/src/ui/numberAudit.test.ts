import { describe, expect, it } from 'vitest'
import { unsupportedNumbers } from './numberAudit'
import type { Finding } from '../store/types'

const findings: Finding[] = [{ id: 'trend-2001-2025', kind: 'trend', title: 'Eğilim',
  summary: '2001–2025; −0,30 mm/gün; %95 güven; 25 yıl' }]

describe('number audit', () => {
  it('does not treat configured source and variable names as measurements', () => {
    expect(unsupportedNumbers('MERRA-2 MOD13Q1 T2M')).toEqual([])
  })
  it('checks numeric claims in brackets, not only prose', () => {
    expect(unsupportedNumbers('[300 ay]', findings).map((t) => t.text)).toEqual(['300'])
  })
  it('allows an individual endpoint year from an evidenced period', () => {
    expect(unsupportedNumbers('2025', findings)).toEqual([])
  })
  it('flags the wrong period even when individual years occur elsewhere', () => {
    expect(unsupportedNumbers('2001–2005', [...findings, { ...findings[0], summary: '2005' }])
      .map((t) => t.text)).toEqual(['2001–2005'])
  })
  it('normalizes decimal and sign notation and range separators', () => {
    expect(unsupportedNumbers('2001-2025: -0.3; %95; 25 yıl', findings)).toEqual([])
  })
  it('excludes citations and ordered list markers, but checks the listed claim', () => {
    expect(unsupportedNumbers('1. 42 ay [trend-2001-2025]\n2) 25 yıl', findings)
      .map((t) => t.text)).toEqual(['42'])
  })
  it('does not silently accept numbers without evidence', () => {
    expect(unsupportedNumbers('300 ay').map((t) => t.text)).toEqual(['300'])
  })
  it('preserves negative signs and original positions', () => {
    const text = 'Sonuç +0,30.'
    const [token] = unsupportedNumbers(text, findings)
    expect(text.slice(token.start, token.end)).toBe('+0,30')
  })
})
