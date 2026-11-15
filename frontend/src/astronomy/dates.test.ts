import { describe, expect, it } from 'vitest'
import { calendarDays, civilDate, countdownTarget, eventDateLabel, eventDates, launchIsFresh, launchPhase, shiftMonth, trackedLaunches, upcomingEvents } from './dates'
import type { AstronomyEvent } from './types'

const blank: AstronomyEvent = {
  id: 'event', category: 'eclipse', title: 'Tutulma', precision: 'day', status: 'predicted',
  date: null, dateEnd: null, startTime: null, endTime: null, peakTime: null, peakEndTime: null,
  windowStart: null, windowEnd: null, windowSourceUrl: null,
  activityStart: null, activityEnd: null, sourceName: 'NASA', sourceUrl: 'https://nasa.gov',
  lastUpdated: null, description: null, location: null, visibility: null, observation: null,
  provider: null, mission: null, rocket: null, image: null,
}
const istanbul = 'Europe/Istanbul'

describe('Gök Olayları tarihleri', () => {
  it('civil dates stay fixed while UTC instants cross local midnight', () => {
    const peak = '2026-11-17T23:45:00Z'
    const shower: AstronomyEvent = { ...blank, category: 'meteor', date: '2026-11-17', peakTime: peak, precision: 'minute' }
    expect(civilDate(peak, istanbul)).toBe('2026-11-18')
    expect(eventDates(shower, istanbul)).toEqual(['2026-11-18', '2026-11-18'])
    expect(eventDateLabel(shower, istanbul)).toContain('02:45')
    expect(eventDates({ ...shower, peakTime: null }, istanbul)).toEqual(['2026-11-17', '2026-11-17'])
  })

  it('shows a nighttime eclipse on both days in zones that span midnight', () => {
    const event = { ...blank, startTime: '2027-02-20T21:12:20Z', endTime: '2027-02-21T01:13:19Z' }
    expect(eventDates(event, 'UTC')).toEqual(['2027-02-20', '2027-02-21'])
    expect(eventDates(event, istanbul)).toEqual(['2027-02-21', '2027-02-21'])
  })

  it('excludes stale, tentative or expired launches from the upcoming queue', () => {
    const now = Date.parse('2026-11-15T23:30:00Z')
    const next: AstronomyEvent = { ...blank, id: 'launch', category: 'launch', status: 'go', precision: 'second', startTime: '2026-11-15T23:31:00Z' }
    const meteor: AstronomyEvent = { ...blank, id: 'meteor', category: 'meteor', date: '2026-11-16' }
    const feed = { status: 'fresh', checkedAt: '2026-11-15T23:10:00Z' }
    expect(launchIsFresh(feed, now)).toBe(false)
    expect(upcomingEvents([meteor, next], now, false, istanbul)).toEqual([meteor])
    expect(upcomingEvents([meteor, next], now, true, istanbul)).toEqual([next, meteor])
    expect(upcomingEvents([{ ...next, status: 'to_confirm' }, next], now + 65_000, true, istanbul)).toEqual([])
    expect(countdownTarget(next, true, now)).toBe(next.startTime)
    expect(countdownTarget(next, false, now)).toBeNull()
    expect(countdownTarget(meteor, true, now)).toBeNull()
    expect(countdownTarget({ ...meteor, precision: 'minute', peakTime: next.startTime }, true, now)).toBeNull()
  })

  it('moves from countdown to open window and awaits the published outcome', () => {
    const launch: AstronomyEvent = {
      ...blank, category: 'launch', status: 'go', precision: 'second',
      startTime: '2026-11-15T17:11:30Z', windowStart: '2026-11-15T17:11:00Z', windowEnd: '2026-11-15T17:40:00Z',
    }
    const before = Date.parse('2026-11-15T17:10:59Z')
    const opening = Date.parse('2026-11-15T17:11:00Z')
    const during = Date.parse('2026-11-15T17:36:00Z')
    const after = Date.parse('2026-11-15T17:40:00Z')
    expect(countdownTarget(launch, true, before)).toBe(launch.startTime)
    expect(launchPhase(launch, opening, true)).toBe('open')
    expect(countdownTarget(launch, true, during)).toBeNull()
    expect(upcomingEvents([launch], during, true)).toEqual([])
    expect(trackedLaunches([launch], during, true)).toEqual({ open: [launch], recent: [] })
    expect(trackedLaunches([launch], after, true)).toEqual({ open: [], recent: [launch] })
    expect(trackedLaunches([launch], during, false)).toEqual({ open: [], recent: [] })
    expect(launchPhase({ ...launch, windowStart: null, windowEnd: null }, during, true)).toBe('awaiting')
    const confirmed = { ...launch, status: 'success' } as const
    expect(launchPhase(confirmed, during, true)).toBeNull()
    expect(upcomingEvents([confirmed], during, true)).toEqual([])
    expect(trackedLaunches([confirmed], during, true).recent).toEqual([confirmed])
  })

  it('includes both local days when a launch window crosses midnight', () => {
    const launch: AstronomyEvent = {
      ...blank, category: 'launch', startTime: '2026-11-15T21:15:00Z',
      windowStart: '2026-11-15T20:55:00Z', windowEnd: '2026-11-15T21:30:00Z',
    }
    expect(eventDates(launch, istanbul)).toEqual(['2026-11-15', '2026-11-16'])
  })

  it('uses Monday-first months and handles year changes and leap days', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(shiftMonth('2026-01', -1)).toBe('2025-12')
    expect(calendarDays('2028-02').slice(0, 3)).toEqual([null, '2028-02-01', '2028-02-02'])
    expect(calendarDays('2028-02')).toContain('2028-02-29')
    expect(calendarDays('2027-02')).toHaveLength(28)
  })
})
