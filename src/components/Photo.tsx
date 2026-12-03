import { useEffect, useRef, useState } from 'react'
import { photoUrl } from '../places'
import { bumpUsage, canUse } from '../usage'

/**
 * A swipeable strip of a place's photos (Google gives up to 10).
 *
 * Each photo is a separately billed Google request, so a photo is fetched
 * only once it is reached: the first one straight away (or on tap when
 * automatic loading is off), the rest as the user swipes to them.
 */
const KEY = 'photosShown'
const shown = new Set<string>(
  (() => {
    try {
      return JSON.parse(sessionStorage.getItem(KEY) || '[]') as string[]
    } catch {
      return []
    }
  })(),
)
/** Count a photo the first time it is fetched this session. */
function markShown(id: string) {
  if (shown.has(id)) return
  shown.add(id)
  bumpUsage('photo')
  try {
    sessionStorage.setItem(KEY, JSON.stringify([...shown]))
  } catch {
    /* fine */
  }
}

export function Photo({
  placeId,
  photoNames,
  apiKey,
  auto,
}: {
  placeId: string
  photoNames: string[]
  apiKey: string
  auto?: boolean
}) {
  const key = (i: number) => `${placeId}#${i}`
  // How far along the strip photos have been fetched; -1 = none yet.
  const [reached, setReached] = useState(() => {
    let n = -1
    while (n + 1 < photoNames.length && shown.has(key(n + 1))) n++
    return n
  })
  const [index, setIndex] = useState(0)
  const [failed, setFailed] = useState<Set<number>>(new Set())
  const strip = useRef<HTMLDivElement>(null)
  const allowed = canUse('photo')

  const reach = (i: number) => {
    if (i <= reached) return
    if (!canUse('photo')) return
    for (let k = reached + 1; k <= i; k++) markShown(key(k))
    setReached(i)
  }

  // Automatic loading waits until the card scrolls into view, so photos of
  // places further down the list are not fetched (or billed) unless seen.
  const waiting = useRef<HTMLDivElement>(null)
  const pendingAuto = reached < 0 && auto && allowed
  useEffect(() => {
    const el = waiting.current
    if (!pendingAuto || !el) return
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          markShown(`${placeId}#0`)
          setReached(0)
        }
      },
      { rootMargin: '150px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [pendingAuto, placeId])

  if (photoNames.length === 0 || failed.has(0)) return null
  if (reached < 0) {
    if (!allowed) return null
    if (auto) return <div ref={waiting} className="gallery gallery-wait" />
    return (
      <button className="photo-tap" onClick={() => reach(0)}>
        📷 Show photos ({photoNames.length})
      </button>
    )
  }

  const go = (i: number) => {
    const el = strip.current
    if (!el) return
    const next = Math.max(0, Math.min(photoNames.length - 1, i))
    reach(next)
    el.scrollTo({ left: next * el.clientWidth, behavior: 'smooth' })
  }

  return (
    <div className="gallery">
      <div
        ref={strip}
        className="gallery-strip"
        onScroll={(e) => {
          const el = e.currentTarget
          const i = Math.round(el.scrollLeft / el.clientWidth)
          if (i !== index) {
            setIndex(i)
            reach(i)
          }
        }}
      >
        {photoNames.map((name, i) => (
          <div className="gallery-slide" key={name}>
            {i <= reached && !failed.has(i) && (
              <img
                src={photoUrl(name, apiKey, 600)}
                alt=""
                // Out of quota or a removed photo: leave the slide blank.
                onError={() => setFailed((f) => new Set(f).add(i))}
              />
            )}
          </div>
        ))}
      </div>
      {photoNames.length > 1 && (
        <>
          {index > 0 && (
            <button className="gallery-nav prev" onClick={() => go(index - 1)} aria-label="Previous photo">
              ‹
            </button>
          )}
          {index < photoNames.length - 1 && (
            <button className="gallery-nav next" onClick={() => go(index + 1)} aria-label="Next photo">
              ›
            </button>
          )}
          <span className="gallery-count">
            {index + 1} / {photoNames.length}
          </span>
          <span className="gallery-dots" aria-hidden="true">
            {photoNames.map((name, i) => (
              <i key={name} className={i === index ? 'on' : ''} />
            ))}
          </span>
        </>
      )}
    </div>
  )
}
