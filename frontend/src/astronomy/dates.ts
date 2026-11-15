import { useEffect, useState } from 'react'
import type { AstronomyEvent } from './types'

export const LOCAL_ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
const calendarFormatters = new Map<string, Intl.DateTimeFormat>()
const civilFormatter = new Intl.DateTimeFormat('tr-TR', { dateStyle: 'long', timeZone: 'UTC' })
const monthFormatter = new Intl.DateTimeFormat('tr-TR', { month: 'long', year: 'numeric', timeZone: 'UTC' })

export function useClock(interval = 15_000, events?: readonly AstronomyEvent[]) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const tick = () => setNow(Date.now())
    const timer = window.setInterval(tick, interval)
    const boundaries = (events ?? []).filter((event) => event.category === 'launch')
      .flatMap((event) => [event.windowStart, event.windowEnd, event.startTime])
      .filter((time): time is string => time !== null)
      .map((time) => Date.parse(time))
      .sort((a, b) => a - b)
    let boundaryTimer: number | undefined
    const scheduleBoundary = () => {
      const current = Date.now()
      const next = boundaries.find((time) => time > current)
      if (next !== undefined && next - current < 2_147_483_647) {
        boundaryTimer = window.setTimeout(() => { tick(); scheduleBoundary() }, next - current)
      }
    }
    scheduleBoundary()
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(timer)
      window.clearTimeout(boundaryTimer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [interval, events])
  return now
}

export function civilDate(value: string | number, zone = LOCAL_ZONE): string {
  let formatter = calendarFormatters.get(zone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
    })
    calendarFormatters.set(zone, formatter)
  }
  const parts = Object.fromEntries(formatter.formatToParts(new Date(value)).map(({ type, value }) => [type, value]))
  return [parts.year, parts.month, parts.day].join('-')
}

export const formatDate = (date: string) => civilFormatter.format(new Date(date))
export const formatMonth = (month: string) => monthFormatter.format(new Date(month + '-01'))

export function formatInstant(value: string, includeSeconds = false, zone = LOCAL_ZONE) {
  return new Intl.DateTimeFormat('tr-TR', {
    dateStyle: 'long', timeStyle: includeSeconds ? 'medium' : 'short', timeZone: zone,
  }).format(new Date(value))
}

export function formatTimeRange(start: string, end: string, seconds = false, zone = LOCAL_ZONE) {
  const first = formatInstant(start, seconds, zone)
  const last = civilDate(start, zone) === civilDate(end, zone)
    ? new Intl.DateTimeFormat('tr-TR', { timeStyle: seconds ? 'medium' : 'short', timeZone: zone }).format(new Date(end))
    : formatInstant(end, seconds, zone)
  return first + ' – ' + last
}

export function launchWindowLabel(event: AstronomyEvent) {
  if (!event.windowStart || !event.windowEnd) return null
  return formatTimeRange(event.windowStart, event.windowEnd, event.precision === 'second' && !event.windowSourceUrl)
}

export function startInstant(event: AstronomyEvent) {
  return event.category === 'meteor' ? event.peakTime : event.startTime ?? event.peakTime
}

export function eventDates(event: AstronomyEvent, zone = LOCAL_ZONE): [string, string] | null {
  const instant = event.windowStart ?? startInstant(event)
  const end = event.category === 'meteor' ? event.peakEndTime : event.windowEnd ?? event.endTime
  const first = instant ? civilDate(instant, zone) : event.date
  if (!first) return null
  return [first, end ? civilDate(end, zone) : event.dateEnd ?? first]
}

export function eventDateLabel(event: AstronomyEvent, zone = LOCAL_ZONE) {
  const instant = startInstant(event)
  if (instant) {
    const date = formatInstant(instant, event.precision === 'second', zone)
    if (event.category === 'meteor' && event.peakEndTime) return formatTimeRange(instant, event.peakEndTime, false, zone)
    return event.precision === 'hour' ? 'Yaklaşık ' + date : date
  }
  if (!event.date) return 'Tarih kesinleşmedi'
  return event.dateEnd ? formatDate(event.date) + ' – ' + formatDate(event.dateEnd) : formatDate(event.date)
}

export function launchPhase(event: AstronomyEvent, now: number, fresh: boolean) {
  if (event.category !== 'launch' || !['go', 'to_confirm'].includes(event.status)) return null
  if (!fresh) return 'stale'
  if (event.status === 'go' && event.windowStart && event.windowEnd &&
      Date.parse(event.windowStart) <= now && now < Date.parse(event.windowEnd)) return 'open'
  if (event.startTime && Date.parse(event.windowEnd ?? event.startTime) <= now) return 'awaiting'
  return 'scheduled'
}

export function trackedLaunches(events: AstronomyEvent[], now: number, fresh: boolean) {
  const open: AstronomyEvent[] = []
  const recent: AstronomyEvent[] = []
  for (const event of events) {
    const phase = launchPhase(event, now, fresh)
    if (phase === 'open') open.push(event)
    else if (phase === 'awaiting' || (event.category === 'launch' &&
      ['in_flight', 'deployed', 'success', 'partial_failure', 'failure'].includes(event.status))) recent.push(event)
  }
  open.sort((a, b) => Date.parse(a.windowEnd ?? '') - Date.parse(b.windowEnd ?? ''))
  recent.sort((a, b) => compareEvents(b, a))
  return { open, recent }
}

export function eventTimeHeading(event: AstronomyEvent) {
  if (event.category === 'meteor') return 'Tahmini zirve'
  if (event.category === 'eclipse') return event.startTime ? 'Küresel başlangıç' : 'En büyük tutulma'
  return event.startTime && ['go', 'to_confirm'].includes(event.status) ? 'Hedef saat' : null
}

export function upcomingEvents(events: AstronomyEvent[], now: number, useLaunches: boolean, zone = LOCAL_ZONE) {
  const today = civilDate(now, zone)
  return events.filter((event) => {
    if (event.category === 'launch' && (event.status !== 'go' || launchPhase(event, now, useLaunches) !== 'scheduled')) return false
    const instant = startInstant(event)
    return instant ? Date.parse(instant) > now : event.date !== null && (event.dateEnd ?? event.date) >= today
  }).sort((a, b) => compareEvents(a, b, zone))
}

export function compareEvents(a: AstronomyEvent, b: AstronomyEvent, zone = LOCAL_ZONE) {
  const date = (event: AstronomyEvent) => eventDates(event, zone)?.[0] ?? '9999'
  const time = (event: AstronomyEvent) => Date.parse(startInstant(event) ?? '') || Infinity
  return date(a).localeCompare(date(b)) || time(a) - time(b) || a.title.localeCompare(b.title, 'tr')
}

export function countdownTarget(event: AstronomyEvent, usingFreshLaunches: boolean, now: number) {
  if (event.category === 'meteor') return null
  if (event.category === 'launch' && (event.status !== 'go' || launchPhase(event, now, usingFreshLaunches) !== 'scheduled')) return null
  const target = startInstant(event)
  return target && ['minute', 'second'].includes(event.precision) && Date.parse(target) > now ? target : null
}

export function shiftMonth(month: string, step: number): string {
  const [year, number] = month.split('-').map(Number)
  return new Date(Date.UTC(year, number - 1 + step, 1)).toISOString().slice(0, 7)
}

export function calendarDays(month: string): (string | null)[] {
  const first = new Date(month + '-01')
  const end = new Date(shiftMonth(month, 1) + '-01')
  const count = (end.getTime() - first.getTime()) / 86_400_000
  const offset = (first.getUTCDay() + 6) % 7
  const slots = Math.ceil((count + offset) / 7) * 7
  return Array.from({ length: slots }, (_, index) => {
    const day = index - offset + 1
    return day > 0 && day <= count ? month + '-' + String(day).padStart(2, '0') : null
  })
}

export function launchIsFresh(feed: { status: string; checkedAt: string | null }, now: number) {
  return feed.status === 'fresh' && Boolean(feed.checkedAt) && now - Date.parse(feed.checkedAt ?? '') <= 15 * 60_000
}
