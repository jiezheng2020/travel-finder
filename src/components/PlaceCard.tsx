import type { LatLng, Place } from '../types'
import { distanceMeters, formatDistance, walkMinutes } from '../geo'
import { directionsUrl, tabelogUrl, tabelogViaGoogleUrl } from '../links'
import { Photo } from './Photo'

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
  return (
    <article className="card">
      {apiKey && photos.length > 0 && (
        <Photo key={p.id} placeId={p.id} photoNames={photos} apiKey={apiKey} auto={showPhoto} />
      )}
      <div className="card-body">
        <div className="card-head">
          <h3>{p.name}</h3>
          <button
            className={`fav ${saved ? 'on' : ''}`}
            onClick={() => onToggleSave(p)}
            aria-label={saved ? 'Remove from saved' : 'Save'}
            aria-pressed={saved}
          >
            {saved ? '♥' : '♡'}
          </button>
        </div>
        <div className="meta">
          {p.rating !== undefined && (
            <span className="rating">
              ★ {p.rating.toFixed(1)}
              {p.ratingCount !== undefined && <small> ({p.ratingCount.toLocaleString()})</small>}
            </span>
          )}
          {p.priceLevel !== undefined && p.priceLevel > 0 && <span>{'¥'.repeat(p.priceLevel)}</span>}
          {p.typeLabel && <span>{p.typeLabel}</span>}
          {p.openNow !== undefined && (
            <span className={p.openNow ? 'open' : 'closed'}>{p.openNow ? 'Open now' : 'Closed'}</span>
          )}
        </div>
        {dist !== undefined && (
          <div className="distance">
            {formatDistance(dist)} · {walkMinutes(dist)} min walk
          </div>
        )}
        {p.summary && <div className="summary">{p.summary}</div>}
        {p.review && (
          <blockquote className="review">
            “{p.review.text}” <cite>{p.review.author}, Google review</cite>
          </blockquote>
        )}
        <div className="address">{p.address}</div>
        {p.note && <div className="note">{p.note}</div>}
        <div className="actions">
          {p.category === 'food' && (
            <a className="btn tabelog" href={tabelogUrl(p)} target="_blank" rel="noreferrer">
              {p.tabelogUrl ? 'Tabelog ✓' : 'Tabelog'}
            </a>
          )}
          {p.category === 'food' && !p.tabelogUrl && (
            <a className="btn" href={tabelogViaGoogleUrl(p)} target="_blank" rel="noreferrer">
              via Google
            </a>
          )}
          <a className="btn" href={directionsUrl(p)} target="_blank" rel="noreferrer">
            Directions
          </a>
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
