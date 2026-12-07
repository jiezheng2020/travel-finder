import type { LatLng, Place } from '../types'
import { distanceMeters, formatDistance, walkMinutes } from '../geo'
import { tabelogUrl } from '../links'
import { Directions } from './Directions'
import { Reviews } from './Reviews'
import { Share } from './Share'
import { Icon } from './Icon'
import { Photo } from './Photo'
import { PlanButton } from './Plan'

interface Props {
  place: Place
  origin?: LatLng
  saved: boolean
  onToggleSave: (p: Place) => void
  apiKey?: string
  /** Load the photo without waiting for a tap */
  showPhoto?: boolean
  onShowOnMap?: (p: Place) => void
  onEditNote?: (p: Place) => void
}

export function PlaceCard({
  place: p,
  origin,
  saved,
  onToggleSave,
  apiKey,
  showPhoto,
  onShowOnMap,
  onEditNote,
}: Props) {
  const dist = origin ? distanceMeters(origin, p.location) : undefined
  const photos = p.photoNames ?? (p.photoName ? [p.photoName] : [])
  const fav = (
    <div className="card-tools">
      <Share place={p} className="fav share" iconOnly />
      <PlanButton place={p} />
      <button
      className={`fav ${saved ? 'on' : ''}`}
      onClick={() => onToggleSave(p)}
      aria-label={saved ? 'Remove from saved' : 'Save'}
      aria-pressed={saved}
    >
        <Icon name="heart" size={18} filled={saved} />
      </button>
    </div>
  )
  const hasPhotos = !!apiKey && photos.length > 0
  const meta = [
    p.typeLabel,
    p.priceLevel !== undefined && p.priceLevel > 0 ? '¥'.repeat(p.priceLevel) : undefined,
    // Walking time only when it is actually walkable.
    dist === undefined
      ? undefined
      : dist <= 3000
        ? `${formatDistance(dist)} · ${walkMinutes(dist)} min walk`
        : `${formatDistance(dist)} away`,
  ].filter(Boolean)
  return (
    <article className="card">
      {hasPhotos && (
        <div className="card-media">
          <Photo key={p.id} placeId={p.id} photoNames={photos} apiKey={apiKey} auto={showPhoto} />
          {fav}
        </div>
      )}
      <div className="card-body">
        <div className="card-head">
          <div className="card-title">
            <h3>{p.name}</h3>
            <div className="meta">
              {meta.map((m, i) => (
                <span key={i}>{m}</span>
              ))}
              {p.openNow !== undefined && (
                <span className={p.openNow ? 'open' : 'closed'}>{p.openNow ? 'Open now' : 'Closed'}</span>
              )}
            </div>
          </div>
          {p.rating !== undefined && (
            <div className="score">
              <b>{p.rating.toFixed(1)}</b>
              {p.ratingCount !== undefined && <small>{p.ratingCount.toLocaleString()} reviews</small>}
            </div>
          )}
          {!hasPhotos && fav}
        </div>
        {p.summary && <div className="summary">{p.summary}</div>}
        {p.review && (
          <blockquote className="review">
            “{p.review.text}” <cite>{p.review.author}, Google review</cite>
          </blockquote>
        )}
        <div className="address">{p.address}</div>
        {p.note && <div className="note">{p.note}</div>}
        <div className="actions">
          {p.category !== 'shopping' && (
            <a className="btn tabelog" href={tabelogUrl(p)} target="_blank" rel="noreferrer">
              {p.tabelogUrl ? 'Tabelog (linked)' : 'Tabelog'}
            </a>
          )}
          <Directions place={p} />
          <Reviews place={p} apiKey={apiKey} />
          {onShowOnMap && (
            <button className="btn" onClick={() => onShowOnMap(p)}>
              Map
            </button>
          )}
          {onEditNote && saved && (
            <button className="btn" onClick={() => onEditNote(p)}>
              Edit
            </button>
          )}
        </div>
      </div>
    </article>
  )
}
