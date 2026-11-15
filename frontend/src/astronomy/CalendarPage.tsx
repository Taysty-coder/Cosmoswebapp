import { useMemo, useState } from 'react'
import { sendChatMessage } from '../api/chat'
import { useCosmicStore } from '../store/useCosmicStore'
import {
  calendarDays, civilDate, compareEvents, eventDates, formatDate, formatInstant,
  formatMonth, launchIsFresh, LOCAL_ZONE, shiftMonth, trackedLaunches, upcomingEvents, useClock,
} from './dates'
import { EventDetails, EventIcon, EventStatus, EventTime } from './EventDetails'
import { CATEGORIES, CATEGORY_LABELS, type AstronomyEvent, type Category } from './types'
import { UpcomingEvent } from './UpcomingEvent'
import { SkyArtwork } from './SkyArtwork'
import type { AstronomyFeedState } from './useAstronomyFeed'

const FILTERS: Record<Category, string> = { meteor: 'Meteorlar', eclipse: 'Tutulmalar', launch: 'Fırlatmalar' }
const WEEKDAYS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz']
const MONTHS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'))
const MONTH_NAMES = new Intl.DateTimeFormat('tr-TR', { month: 'long', timeZone: 'UTC' })
const NO_EVENTS: AstronomyEvent[] = []

function EventRow({ event, now, fresh, onClick }: { event: AstronomyEvent; now: number; fresh: boolean; onClick: () => void }) {
  return <li>
    <button className="sky-event-row" data-category={event.category} onClick={onClick}>
      <span className="sky-row-icon"><EventIcon category={event.category} /></span>
      <span>
        <strong>{event.title}</strong>
        <small><EventTime event={event} /></small>
        <EventStatus event={event} now={now} fresh={fresh} />
      </span>
      <span className="sky-row-arrow" aria-hidden="true">↗</span>
    </button>
  </li>
}

function LoadingCalendar() {
  return <div className="sky-loading" role="status">
    <span>Gök olayları yükleniyor…</span>
    <div aria-hidden="true">{Array.from({ length: 28 }, (_, i) => <i key={i} />)}</div>
  </div>
}

export default function CalendarPage({ state }: { state: AstronomyFeedState }) {
  const { feed, failed, loading, refresh } = state
  const events = feed?.events ?? NO_EVENTS
  const now = useClock(15_000, events)
  const today = civilDate(now)
  const [initialEvent] = useState<{ id: string; day?: string } | undefined>(() => window.history.state?.astronomyEvent)
  const [month, setMonth] = useState(() => (initialEvent?.day ?? today).slice(0, 7))
  const [selectedDay, setSelectedDay] = useState(() => initialEvent?.day ?? today)
  const [active, setActive] = useState<Category[]>([])
  const [details, setDetails] = useState(initialEvent?.id ?? null)
  const [showUnscheduled, setShowUnscheduled] = useState(false)
  const chatBusy = useCosmicStore((s) => s.chat.isLoading)
  const openChat = useCosmicStore((s) => s.openChat)
  const fresh = Boolean(feed && !failed && launchIsFresh(feed.launches, now))
  const upcoming = upcomingEvents(events, now, fresh)
  const { open, recent } = trackedLaunches(events, now, fresh)
  const next = open[0] ?? upcoming[0]
  const tracking = [...open.slice(1), ...recent]
  const selected = events.find((event) => event.id === details)
  const monthStart = month + '-01'
  const monthEnd = shiftMonth(month, 1) + '-01'
  const year = Number(month.slice(0, 4))
  const catalogYears = feed?.catalogYears ?? []
  const minYear = Math.min(year, Number(today.slice(0, 4)) - 1, ...catalogYears)
  const maxYear = Math.max(year, Number(today.slice(0, 4)) + 1, ...catalogYears)
  const years = Array.from({ length: maxYear - minYear + 1 }, (_, i) => minYear + i)

  const { byDay, monthly, unscheduled } = useMemo(() => {
    const byDay = new Map<string, AstronomyEvent[]>()
    const monthly: AstronomyEvent[] = []
    const unscheduled: AstronomyEvent[] = []
    const days = calendarDays(month).filter((day): day is string => Boolean(day))
    for (const event of events.filter((item) => !active.length || active.includes(item.category)).sort((a, b) => compareEvents(a, b))) {
      const dates = eventDates(event)
      if (!dates) {
        unscheduled.push(event)
        continue
      }
      const [first, last] = dates
      if (last < monthStart || first >= monthEnd) continue
      monthly.push(event)
      for (const day of days) {
        if (first <= day && day <= last) byDay.set(day, [...(byDay.get(day) ?? []), event])
      }
    }
    return { byDay, monthly, unscheduled }
  }, [events, active, month, monthStart, monthEnd])

  const selectMonth = (value: string) => {
    setMonth(value)
    setSelectedDay(today.startsWith(value) ? today : '')
  }
  const showEvent = (event: AstronomyEvent) => {
    const day = eventDates(event)?.[0]
    if (day) {
      setMonth(day.slice(0, 7))
      setSelectedDay(day)
    }
    setDetails(event.id)
  }
  const askAura = (event: AstronomyEvent) => {
    setDetails(null)
    openChat()
    void sendChatMessage(`“${event.title.slice(0, 1750)}” hakkında daha fazla bilgi verir misin?`, event.id)
    requestAnimationFrame(() => document.getElementById('astra-input')?.focus({ preventScroll: true }))
  }
  const agenda = selectedDay ? byDay.get(selectedDay) ?? [] : monthly
  const nextAstronomical = upcoming.find((event) => event.category !== 'launch' && event.id !== next?.id)

  return <section className="sky-page sky-ui" aria-labelledby="sky-heading">
    <div className="sky-shell">
      <header className="sky-hero">
        <div className="sky-hero-art"><SkyArtwork /></div>
        <div className="sky-hero-copy">
          <p className="sky-kicker"><span aria-hidden="true" />COSMO Gözlemevi</p>
          <h1 id="sky-heading">Gökyüzünde<br /><em>sırada ne var?</em></h1>
          <p>Meteor yağmurlarından uzay görevlerine.<br />Bir sonraki keşfini gökyüzüyle planla.</p>
          <a className="sky-hero-link" href="#sky-calendar-title" onClick={(event) => {
            event.preventDefault()
            document.getElementById('sky-calendar-title')?.scrollIntoView({ block: 'start' })
          }}>Gözlem takvimini keşfet <span aria-hidden="true">↓</span></a>
        </div>
        <div className="sky-hero-caption" aria-hidden="true"><span>GÖZLEM • KEŞİF • MERAK</span><span>Gökyüzü illüstrasyonu</span></div>
      </header>
      <div className="sky-observatory-bar">
        <dl className="sky-telemetry">
          <div><dt>Bugün</dt><dd>{formatDate(today)}</dd></div>
          <div><dt>Saat dilimi</dt><dd>{LOCAL_ZONE}</dd></div>
          <div><dt>Yaklaşan kayıt</dt><dd>{feed ? upcoming.length : '—'}</dd></div>
        </dl>
        {feed && <p className={`sky-source-summary${fresh ? '' : ' sky-warning'}`}>
          <span className="sky-feed-indicator" data-fresh={fresh} aria-hidden="true" />
          <span>{feed.launches.checkedAt
            ? (fresh ? 'Fırlatma akışı kontrol edildi' : 'Son alınan fırlatma programı')
            : 'Fırlatma akışına ulaşılamıyor'}
            {feed.launches.checkedAt && <small>{formatInstant(feed.launches.checkedAt)}</small>}
          </span>
        </p>}
      </div>
      {next && <UpcomingEvent event={next} launchesFresh={fresh} now={now} onDetails={() => showEvent(next)} />}
      {feed && !next && <p className="sky-notice">Yaklaşan tarihli olay kaydı bulunamadı.</p>}
      {tracking.length > 0 && <section className="sky-tracking" aria-labelledby="sky-tracking-title">
        <h2 id="sky-tracking-title" className="sky-kicker">Fırlatma takibi</h2>
        <ul>{tracking.map((event) => <EventRow key={event.id} event={event} now={now} fresh={fresh} onClick={() => showEvent(event)} />)}</ul>
      </section>}
      {failed && <div className="sky-notice sky-warning" role="status">
        {feed ? 'Takvim yenilenemedi. Son alınan kayıtlar gösteriliyor.' : 'Takvim yüklenemedi. Bağlantıyı kontrol edip tekrar deneyin.'}
        <button className="sky-button" disabled={loading} onClick={() => void refresh()}>Tekrar dene</button>
      </div>}
      {!feed && !failed && <LoadingCalendar />}
      {feed && <>
        <section className="sky-calendar" aria-labelledby="sky-calendar-title">
          <header className="sky-calendar-toolbar">
            <div>
              <p className="sky-kicker">Gözlem takvimi</p>
              <h2 id="sky-calendar-title" aria-live="polite">{formatMonth(month)}</h2>
              <p className="sky-calendar-summary">{monthly.length} kayıt <span aria-hidden="true">·</span> {byDay.size} etkinlik günü{active.length > 0 ? ' · Filtreli görünüm' : ''}</p>
            </div>
            <div className="sky-calendar-controls">
              <button className="sky-icon-button" onClick={() => selectMonth(shiftMonth(month, -1))} aria-label="Önceki ay">‹</button>
              <button className="sky-button" onClick={() => { setMonth(today.slice(0, 7)); setSelectedDay(today) }}>Bugüne dön</button>
              <button className="sky-icon-button" onClick={() => selectMonth(shiftMonth(month, 1))} aria-label="Sonraki ay">›</button>
              <select aria-label="Ay" value={month.slice(5)} onChange={(e) => selectMonth(year + '-' + e.target.value)}>
                {MONTHS.map((value) => <option key={value} value={value}>{MONTH_NAMES.format(new Date('2000-' + value + '-01'))}</option>)}
              </select>
              <select aria-label="Yıl" value={year} onChange={(e) => selectMonth(e.target.value + month.slice(4))}>
                {years.map((value) => <option key={value}>{value}</option>)}
              </select>
            </div>
          </header>
          <div className="sky-filter-bar"><div className="sky-filters" aria-label="Olay türü filtreleri" role="group">
            <button className="sky-filter" aria-pressed={active.length === 0} onClick={() => setActive([])}>Hepsi</button>
            {CATEGORIES.map((category) => <button className="sky-filter" key={category} data-category={category}
              aria-pressed={active.includes(category)} onClick={() => setActive((current) => current.includes(category)
                ? current.filter((item) => item !== category) : [...current, category])}>
              <EventIcon category={category} />{FILTERS[category]}
            </button>)}
          </div><span className="sky-calendar-hint">Bir gün seç, gökyüzünü keşfet.</span></div>
          {!catalogYears.includes(year) && <p className="sky-coverage">Meteor ve tutulma kataloğu {catalogYears.join('–')} yıllarını kapsıyor.</p>}
          {!fresh && <p className="sky-coverage sky-warning" role="status">{feed.launches.checkedAt
            ? 'Fırlatmaların son doğrulanan programı gösteriliyor · ' + formatInstant(feed.launches.checkedAt)
            : 'Fırlatma akışına şu anda ulaşılamıyor.'}</p>}
          <div className="sky-calendar-body">
            <div className="sky-grid-wrap">
              <div className="sky-weekdays" aria-hidden="true">{WEEKDAYS.map((day) => <span key={day}>{day}</span>)}</div>
              <div className="sky-grid" key={month} aria-label={formatMonth(month)}>
                {calendarDays(month).map((day, index) => {
                  if (!day) return <span key={index} className="sky-day sky-day-blank" aria-hidden="true" />
                  const items = byDay.get(day) ?? []
                  const kinds = [...new Set(items.map((item) => item.category))]
                  return <div className="sky-day" key={day} data-today={day === today} data-selected={day === selectedDay}>
                    <button className="sky-day-picker" aria-label={`${formatDate(day)}, ${items.length} olay`}
                      aria-pressed={day === selectedDay} aria-current={day === today ? 'date' : undefined}
                      onClick={() => setSelectedDay(day)} title={items.map((item) => item.title).join('\n') || undefined}>
                      <span>{Number(day.slice(8))}</span>
                      <span className="sky-day-dots" aria-hidden="true">
                        {kinds.map((category) => <i key={category} data-category={category} />)}
                        {items.length > 1 && <small>{items.length}</small>}
                      </span>
                    </button>
                    {items.slice(0, 2).map((event) => <button className="sky-day-event" key={event.id}
                      data-category={event.category} onClick={() => { setSelectedDay(day); setDetails(event.id) }}
                      aria-label={`${event.title} · ${CATEGORY_LABELS[event.category]}`} title={event.title}>
                      <EventIcon category={event.category} /><span>{event.title}</span>
                    </button>)}
                    {items.length > 2 && <button className="sky-day-more" onClick={() => setSelectedDay(day)}>+{items.length - 2} olay</button>}
                  </div>
                })}
              </div>
            </div>
            <aside className="sky-agenda" aria-labelledby="sky-agenda-title">
              <p className="sky-kicker">Gözlem ajandası</p>
              <div className="sky-agenda-heading">
                <h3 id="sky-agenda-title">{selectedDay ? formatDate(selectedDay) : 'Bu ayın olayları'}</h3>
                {selectedDay && <button className="sky-text-button" onClick={() => setSelectedDay('')}>Tüm ay</button>}
              </div>
              {!agenda.length && <div className="sky-agenda-empty"><span aria-hidden="true">✧</span><p>{selectedDay ? 'Bu gün için kayıtlı bir olay yok.' : 'Bu ay filtrelere uyan kayıt bulunamadı.'}</p><small>{monthly.length > 0 ? 'Ayın diğer keşifleri hemen aşağıda.' : 'Başka bir ay veya olay türü seçebilirsin.'}</small></div>}
              {!agenda.length && monthly.length > 0 && <h4 className="sky-agenda-month">Bu ayın olayları</h4>}
              {(agenda.length > 0 || monthly.length > 0) && <ul>{(agenda.length ? agenda : monthly)
                .map((event) => <EventRow key={event.id} event={event} now={now} fresh={fresh} onClick={() => setDetails(event.id)} />)}</ul>}
              {unscheduled.length > 0 && <div className="sky-unscheduled">
                <button className="sky-text-button" aria-expanded={showUnscheduled} aria-controls="sky-unscheduled"
                  onClick={() => setShowUnscheduled(!showUnscheduled)}>Tarihi kesinleşmeyen fırlatmalar · {unscheduled.length}</button>
                <ul id="sky-unscheduled" hidden={!showUnscheduled}>
                  {unscheduled.map((event) => <EventRow key={event.id} event={event} now={now} fresh={fresh} onClick={() => setDetails(event.id)} />)}
                </ul>
              </div>}
            </aside>
          </div>
        </section>
        {nextAstronomical && <section className="sky-observation-note" data-category={nextAstronomical.category} aria-label="Yaklaşan gözlem fırsatı">
          <span className="sky-note-icon"><EventIcon category={nextAstronomical.category} /></span>
          <div><p className="sky-kicker">Gözlem için sıradaki</p><h3>{nextAstronomical.title}</h3><p><EventTime event={nextAstronomical} /> · Görünürlük ve gözlem koşullarını incele.</p></div>
          <button className="sky-text-button" onClick={() => showEvent(nextAstronomical)}>Olayı keşfet <span aria-hidden="true">↗</span></button>
        </section>}
        <footer className="sky-feed-footer">
          <p className="sky-kicker">Gökyüzüne merak, bilgiye kaynak.</p>
          <p>Meteor verisi <a href="https://www.imo.net/" target="_blank" rel="noreferrer">International Meteor Organization (IMO)</a>
            {' · '}Tutulma verisi <a href="https://eclipse.gsfc.nasa.gov/" target="_blank" rel="noreferrer">NASA GSFC</a>
            {' · '}Katalog kontrolü {formatDate(feed.catalogReviewedOn)}</p>
          <p>Fırlatma verisi <a href="https://thespacedevs.com/llapi" target="_blank" rel="noreferrer">The Space Devs</a>
            {' · '}Astronomi seçkisi {catalogYears.join('–')}{feed.launches.hasMore && ' · Fırlatma akışı ilk 50 kayıtla sınırlı'}</p>
          <p>Takvim, kaynağa kayıtlı olayları gösterir. Gözlem görünürlüğü konuma; fırlatma programları operasyon koşullarına bağlıdır.</p>
        </footer>
      </>}
    </div>
    {selected && <EventDetails key={selected.id} event={selected}
      checkedAt={feed?.launches.checkedAt ?? null} reviewedOn={feed?.catalogReviewedOn ?? null} stale={!fresh} now={now} chatBusy={chatBusy}
      onClose={() => setDetails(null)} onAsk={() => askAura(selected)} />}
  </section>
}
