import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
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
export function markShown(id: string) {
  if (shown.has(id)) return
  shown.add(id)
  bumpUsage('photo')
  try {
    sessionStorage.setItem(KEY, JSON.stringify([...shown]))
  } catch {
    /* fine */
  }
}

/** One small picture of a place: its first photo, counted like any other photo request. */
export function Thumb({ placeId, photoName, apiKey, className = 'thumb', onBad }: { placeId: string; photoName?: string; apiKey?: string; className?: string; onBad?: () => void }) {
  const [bad, setBad] = useState(false)
  const id = `${placeId}#0`
  if (!photoName || !apiKey || bad || (!shown.has(id) && !canUse('photo'))) return <span className={`${className} none`} />
  // Same size as the card gallery, so a photo already seen is not fetched again.
  return <img className={className} src={photoUrl(photoName, apiKey, 600)} alt="" loading="lazy" onLoad={() => markShown(id)} onError={() => (setBad(true), onBad?.())} />
}

export function Photo({
  placeId,
  photoNames,
  apiKey,
  auto,
  onBad,
}: {
  placeId: string
  photoNames: string[]
  apiKey: string
  auto?: boolean
  /** The first photo did not load */
  onBad?: () => void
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
  const [zoomed, setZoomed] = useState(false)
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
        // Tapping a photo opens it full screen.
        onClick={() => setZoomed(true)}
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
                onError={() => {
                  setFailed((f) => new Set(f).add(i))
                  if (i === 0) onBad?.()
                }}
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
      {zoomed && (
        <Viewer
          names={photoNames}
          apiKey={apiKey}
          start={index}
          reached={reached}
          failed={failed}
          onReach={reach}
          onFail={(i) => setFailed((f) => new Set(f).add(i))}
          onClose={(i) => {
            setZoomed(false)
            setIndex(i)
            const el = strip.current
            if (el) el.scrollLeft = i * el.clientWidth
          }}
        />
      )}
    </div>
  )
}

/** Full-screen photos: swipe sideways to move, swipe down or tap the cross to close. */
function Viewer({
  names,
  apiKey,
  start,
  reached,
  failed,
  onReach,
  onFail,
  onClose,
}: {
  names: string[]
  apiKey: string
  start: number
  reached: number
  failed: Set<number>
  onReach: (i: number) => void
  onFail: (i: number) => void
  onClose: (index: number) => void
}) {
  const strip = useRef<HTMLDivElement>(null)
  const [index, setIndex] = useState(start)
  const touch = useRef<{ x: number; y: number }>(undefined)
  useLayoutEffect(() => {
    const el = strip.current
    if (el) el.scrollLeft = start * el.clientWidth
    // Only on opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose(index)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [index, onClose])
  const go = (i: number) => {
    const el = strip.current
    if (!el) return
    const next = Math.max(0, Math.min(names.length - 1, i))
    onReach(next)
    el.scrollTo({ left: next * el.clientWidth, behavior: 'smooth' })
  }
  return createPortal(
    <div
      className="viewer"
      role="dialog"
      aria-label="Photos"
      onClick={(e) => e.stopPropagation()}
      onTouchStart={(e) => (touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
      onTouchEnd={(e) => {
        const t = touch.current
        if (!t) return
        const dx = e.changedTouches[0].clientX - t.x
        const dy = e.changedTouches[0].clientY - t.y
        if (dy > 90 && dy > Math.abs(dx) * 1.5) onClose(index)
      }}
    >
      <div
        ref={strip}
        className="viewer-strip"
        onScroll={(e) => {
          const el = e.currentTarget
          const i = Math.round(el.scrollLeft / el.clientWidth)
          if (i !== index) {
            setIndex(i)
            onReach(i)
          }
        }}
      >
        {names.map((name, i) => (
          <div className="viewer-slide" key={name}>
            {i <= reached && !failed.has(i) && (
              // Same size as the small photo, so it is already loaded and not billed twice.
              <img src={photoUrl(name, apiKey, 600)} alt="" onError={() => onFail(i)} />
            )}
          </div>
        ))}
      </div>
      <button className="viewer-close" onClick={() => onClose(index)} aria-label="Close photos">
        ×
      </button>
      {names.length > 1 && (
        <>
          {index > 0 && (
            <button className="gallery-nav prev" onClick={() => go(index - 1)} aria-label="Previous photo">
              ‹
            </button>
          )}
          {index < names.length - 1 && (
            <button className="gallery-nav next" onClick={() => go(index + 1)} aria-label="Next photo">
              ›
            </button>
          )}
          <span className="viewer-count">
            {index + 1} / {names.length}
          </span>
        </>
      )}
    </div>,
    document.body,
  )
}
