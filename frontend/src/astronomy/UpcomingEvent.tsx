import { countdownTarget, launchIsFresh, launchPhase, launchWindowLabel, trackedLaunches, upcomingEvents, useClock } from './dates'
import { Countdown, EventIcon, EventStatus, EventTime } from './EventDetails'
import { CATEGORY_LABELS, type AstronomyEvent } from './types'
import type { AstronomyFeedState } from './useAstronomyFeed'

export function UpcomingEvent({ event, launchesFresh, now, onDetails }: {
  event: AstronomyEvent
  launchesFresh: boolean
  now: number
  onDetails: () => void
}) {
  const phase = launchPhase(event, now, launchesFresh)
  const target = countdownTarget(event, launchesFresh, now)
  const launchWindow = launchWindowLabel(event)
  return <section className="sky-next" data-category={event.category} data-phase={phase} aria-labelledby="sky-next-title">
    <div className="sky-next-icon"><EventIcon category={event.category} /></div>
    <div className="sky-next-info">
      <p className="sky-kicker">{phase === 'open' ? 'Fırlatma takibi' : 'Sıradaki gök olayı'}</p>
      <h2 id="sky-next-title">{event.title}</h2>
      <p>{CATEGORY_LABELS[event.category]} <span aria-hidden="true">·</span> <EventTime event={event} /></p>
      <EventStatus event={event} now={now} fresh={launchesFresh} />
      {launchWindow && <p className="sky-next-window">Pencere · {launchWindow}</p>}
    </div>
    {target && <div className="sky-next-timer"><span className="sky-timer-label">Hedef zamana kalan</span><Countdown key={target} target={target} seconds={event.precision === 'second'} /></div>}
    <button className="sky-button" onClick={onDetails}>Detayları gör <span aria-hidden="true">↗</span></button>
  </section>
}

export function HomeUpcomingEvent({ state, onExplore }: {
  state: AstronomyFeedState
  onExplore: (event?: AstronomyEvent) => void
}) {
  const { feed, failed } = state
  const now = useClock(15_000, feed?.events)
  const fresh = Boolean(feed && !failed && launchIsFresh(feed.launches, now))
  const open = feed && trackedLaunches(feed.events, now, fresh).open[0]
  const event = open || (feed && upcomingEvents(feed.events, now, fresh)[0])
  return <section className="sky-home-event sky-ui" aria-labelledby="sky-home-title" data-category={event?.category}>
    <h3 id="sky-home-title" className="sky-kicker">{open ? 'Fırlatma penceresi açık' : 'Yaklaşan gök olayı'}</h3>
    {event ? <div className="sky-home-feature">
      <EventIcon category={event.category} />
      <div>
        <p className="sky-home-name">{event.title}</p>
        <p className="sky-home-date">{CATEGORY_LABELS[event.category]} · <EventTime event={event} /></p>
      </div>
      <button className="sky-button" onClick={() => onExplore(event)}>Detay</button>
    </div> : <p className="sky-home-date">{failed ? 'Takvime şu anda ulaşılamıyor.' : feed ? 'Yaklaşan olay kaydı yok.' : 'Takvim yükleniyor…'}</p>}
    <button className="sky-text-button" onClick={() => onExplore()}>Gök Olaylarını Keşfet <span aria-hidden="true">↗</span></button>
  </section>
}
