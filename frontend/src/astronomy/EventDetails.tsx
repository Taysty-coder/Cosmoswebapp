import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { CATEGORY_LABELS, type AstronomyEvent, type Category } from './types'
import { eventDateLabel, eventTimeHeading, formatDate, formatInstant, formatTimeRange, launchPhase, launchWindowLabel, LOCAL_ZONE, useClock } from './dates'
import { SkyArtwork } from './SkyArtwork'

export function EventIcon({ category }: { category: Category }) {
  const paths = {
    meteor: 'M4 4l7 7m-8 0 4 4m4-12 4 4m.6 1.6a5 5 0 1 1-7 7l4.8-4.8 2.2-2.2Z',
    eclipse: 'M16.7 4.7a7.5 7.5 0 1 0 2.6 12.5 7.5 7.5 0 0 1-2.6-12.5Z M5 12a7 7 0 0 0 5.5 6.8',
    launch: 'M10 15l-3-3c1.7-5.3 6.7-8.4 13-9-.6 6.3-3.7 11.3-9 13Zm-3-3-3 .7 2-4.2 3.7-.9M11 16l-.7 4 4.2-2 .9-3.7m-9.4 1.2L3 20m12-11h.01',
  }
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[category]} /></svg>
}

const launchStatuses = {
  predicted: '',
  go: 'Fırlatmaya hazır · hedef saat değişebilir',
  to_confirm: 'Teyit bekliyor',
  to_determine: 'Tarih belirlenecek',
  hold: 'Beklemeye alındı',
  in_flight: 'Uçuşta',
  deployed: 'Yük ayrıldı',
  success: 'Fırlatma başarılı',
  partial_failure: 'Fırlatma kısmen başarısız',
  failure: 'Fırlatma başarısız',
}

export function EventStatus({ event, now, fresh }: { event: AstronomyEvent; now: number; fresh: boolean }) {
  if (event.category !== 'launch') return null
  const phase = launchPhase(event, now, fresh)
  const status = phase === 'open' ? 'Fırlatma penceresi açık'
    : phase === 'awaiting' ? 'Fırlatma durumu bekleniyor'
    : phase === 'stale' ? 'Son bilinen program · güncelleme bekleniyor'
    : launchStatuses[event.status]
  return <span className="sky-status" data-phase={phase}>{status}</span>
}

export function EventTime({ event }: { event: AstronomyEvent }) {
  const heading = eventTimeHeading(event)
  return <>{heading && <>{heading} · </>}{eventDateLabel(event)}</>
}

export function Countdown({ target, seconds }: { target: string; seconds: boolean }) {
  const now = useClock(seconds ? 1000 : 10_000)
  const remaining = Date.parse(target) - now
  if (remaining <= 0) return null
  const minutes = Math.floor(remaining / 60_000)
  const items = [
    [Math.floor(minutes / 1440), 'gün'],
    [Math.floor(minutes / 60) % 24, 'sa'],
    [minutes % 60, 'dk'],
    ...(seconds ? [[Math.floor(remaining / 1000) % 60, 'sn']] : []),
  ]
  return <div className="sky-countdown" aria-label="Olay zamanına kalan süre">
    {items.map(([value, unit]) => <span key={unit}><strong>{String(value).padStart(2, '0')}</strong> {unit}</span>)}
  </div>
}

function DetailField({ label, children }: { label: string; children: ReactNode }) {
  return <div><dt>{label}</dt><dd>{children}</dd></div>
}

export function EventDetails({ event, checkedAt, reviewedOn, stale, now, chatBusy, onClose, onAsk }: {
  event: AstronomyEvent
  checkedAt: string | null
  reviewedOn: string | null
  stale: boolean
  now: number
  chatBusy: boolean
  onClose: () => void
  onAsk: () => void
}) {
  const titleId = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const [imageFailed, setImageFailed] = useState(false)
  const image = imageFailed ? null : event.image
  const isMeteor = event.category === 'meteor'
  const isEclipse = event.category === 'eclipse'
  const instant = Boolean(event.startTime || event.peakTime)
  const launchWindow = launchWindowLabel(event)

  useEffect(() => {
    const node = dialog.current
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    node?.showModal()
    return () => {
      node?.close()
      if (previous?.isConnected) previous.focus({ preventScroll: true })
    }
  }, [])

  return (
    <dialog ref={dialog} className="sky-detail sky-ui" aria-labelledby={titleId}
      onCancel={(e) => { e.preventDefault(); onClose() }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <section className="sky-detail-inner" data-category={event.category}>
        <header className="sky-detail-header">
          <span className="sky-category"><EventIcon category={event.category} />{CATEGORY_LABELS[event.category]}</span>
          <button autoFocus className="sky-icon-button" aria-label="Detayı kapat" onClick={onClose}>×</button>
        </header>
        <h2 id={titleId}>{event.title}</h2>
        <EventStatus event={event} now={now} fresh={!stale} />
        {event.category === 'launch' && stale && <p className="sky-warning">Son doğrulanan program gösteriliyor. Fırlatma bilgisi değişmiş olabilir.</p>}
        {image ? <figure className="sky-detail-photo">
          <img src={image.url} alt={event.title + ' · görev görseli'} onError={() => setImageFailed(true)} />
          <figcaption>{image.credit} · <a href={image.licenseUrl} target="_blank" rel="noreferrer">{image.license}</a></figcaption>
        </figure> : <div className="sky-detail-art"><SkyArtwork category={event.category} /></div>}
        <dl className="sky-detail-fields">
          <DetailField label={isMeteor ? 'Tahmini zirve' : isEclipse ? 'En büyük tutulma' : eventTimeHeading(event) ?? 'Kaynakta kayıtlı tarih'}>
            {isEclipse && event.peakTime ? formatInstant(event.peakTime, event.precision === 'second') : eventDateLabel(event)}
            {instant && <small>{LOCAL_ZONE}{isEclipse ? ' · Küresel hesaplama' : ''}</small>}
          </DetailField>
          {event.activityStart && event.activityEnd && <DetailField label="Aktif dönem">{formatDate(event.activityStart)} – {formatDate(event.activityEnd)}</DetailField>}
          {isEclipse && event.startTime && event.endTime &&
            <DetailField label="Küresel başlangıç ve bitiş">
              {formatTimeRange(event.startTime, event.endTime, event.precision === 'second')}
              <small>Yerel gözlem saati, bulunduğun konuma göre değişir.</small>
            </DetailField>}
          {launchWindow && <DetailField label="Yayımlanan fırlatma penceresi">
            {launchWindow}
            <small>{LOCAL_ZONE} · {event.windowSourceUrl
              ? <a href={event.windowSourceUrl} target="_blank" rel="noreferrer">{event.provider ?? 'Fırlatma sağlayıcısı'} ↗</a>
              : event.sourceName}</small>
          </DetailField>}
          {event.rocket && <DetailField label="Roket">{event.rocket}</DetailField>}
          {event.provider && <DetailField label="Fırlatma sağlayıcısı">{event.provider}</DetailField>}
          {event.location && <DetailField label="Fırlatma konumu">{event.location}</DetailField>}
          {event.visibility && <DetailField label="Görünürlük bölgeleri">{event.visibility}</DetailField>}
          {event.observation && <DetailField label="Gözlem koşulları">{event.observation}</DetailField>}
        </dl>
        {event.description && <section className="sky-description">
          <h3>{event.category === 'launch' ? 'Görev açıklaması' : 'Bilimsel açıklama'}</h3>
          <p>{event.description}</p>
        </section>}
        <footer className="sky-detail-footer">
          {isMeteor && <small>Kaynak <a href="https://www.imo.net/" target="_blank" rel="noreferrer">International Meteor Organization (IMO)</a></small>}
          <a className="sky-source-link" href={event.sourceUrl} target="_blank" rel="noreferrer">{event.sourceName} ↗</a>
          {event.lastUpdated && <small>Kaynak güncellemesi · {formatInstant(event.lastUpdated)}</small>}
          {event.category !== 'launch' && reviewedOn && <small>Katalog kontrolü · {formatDate(reviewedOn)}</small>}
          {event.category === 'launch' && checkedAt && <small>Akış kontrolü · {formatInstant(checkedAt)}</small>}
          <p>AURA yanıtı yapay zekâ tarafından üretilir. Yukarıdaki bilgiler kaynak kayıtlarından gelir.</p>
          <button className="sky-button sky-button-primary" disabled={chatBusy} onClick={onAsk}>
            {chatBusy ? 'AURA yanıt veriyor…' : 'AURA’ya Bu Olayı Sor'}
          </button>
        </footer>
      </section>
    </dialog>
  )
}
