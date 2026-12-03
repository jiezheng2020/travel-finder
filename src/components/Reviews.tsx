import { useState } from 'react'
import { createPortal } from 'react-dom'
import { fetchReviews } from '../places'
import type { Place, Review } from '../types'

const stars = (n: number) => '★'.repeat(Math.round(n)) + '☆'.repeat(5 - Math.round(n))

/**
 * Reviews button. Google sends up to five reviews with each search, so opening
 * them is free; only a place that came without them (an older saved place)
 * costs one extra Google request when tapped.
 */
export function Reviews({ place, apiKey, className = 'btn' }: { place: Place; apiKey?: string; className?: string }) {
  const [open, setOpen] = useState(false)
  const [fetched, setFetched] = useState<Review[]>()
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle')
  const reviews = place.reviews ?? fetched

  const show = async () => {
    setOpen(true)
    if (reviews || !apiKey || state === 'loading') return
    setState('loading')
    try {
      setFetched(await fetchReviews(apiKey, place.id))
      setState('idle')
    } catch {
      setState('error')
    }
  }

  return (
    <>
      <button className={className} onClick={show}>
        Reviews
      </button>
      {open &&
        createPortal(
          <div className="sheet-backdrop" onClick={() => setOpen(false)}>
            <div className="sheet reviews" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Reviews">
              <h2>{place.name}</h2>
              {place.rating !== undefined && (
                <p className="reviews-score">
                  <b>{place.rating.toFixed(1)}</b>
                  <span className="stars">{stars(place.rating)}</span>
                  {place.ratingCount !== undefined && <span>{place.ratingCount.toLocaleString()} Google reviews</span>}
                </p>
              )}
              {state === 'loading' && <p className="hint">Loading reviews…</p>}
              {state === 'error' && <p className="error">Could not load reviews.</p>}
              {reviews?.length === 0 && <p className="hint">No written reviews yet.</p>}
              {reviews?.map((r, i) => (
                <article className="review-item" key={i}>
                  <div className="review-head">
                    {r.rating !== undefined && <span className="stars">{stars(r.rating)}</span>}
                    <span>
                      {r.author}
                      {r.when && ` · ${r.when}`}
                    </span>
                  </div>
                  <p>{r.text}</p>
                </article>
              ))}
              {reviews && reviews.length > 0 && (
                <p className="hint">Google shares up to five reviews here. Translated ones are shown in English.</p>
              )}
              {place.mapsUrl && (
                <a className="btn big" href={place.mapsUrl} target="_blank" rel="noreferrer">
                  All reviews on Google Maps
                </a>
              )}
              <div className="row">
                <button className="btn primary" onClick={() => setOpen(false)}>
                  Done
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
