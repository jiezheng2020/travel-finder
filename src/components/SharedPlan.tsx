import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { tabelogSearchUrl } from '../links'
import { SHORT_HASH, openError, readShort } from '../shares'
import { SHARE_HASH, SLOTS, SLOT_LABEL, dayLabel, reservedLabel, decodeShared, sharedPhotos, slotOf, type SharedItem, type SharedPlan as Data } from '../plan'
import { Loader, Logo } from './Logo'

const mapsUrl = (i: SharedItem) =>
  `https://www.google.com/maps/search/?${new URLSearchParams({ api: '1', query: i.n, query_place_id: i.i }).toString()}`

const tabelogUrl = (i: SharedItem) => i.t ?? tabelogSearchUrl(i.j ?? i.n, i.r)

const KIND = { food: 'Food', cafe: 'Café', shopping: 'Clothes' } as const

/**
 * One Google Maps link that shows a group of places together, as stops on a
 * walking route. Google takes at most 9 stops between the two ends.
 */
function allInMaps(items: SharedItem[]): string | undefined {
  if (items.length < 2 || items.length > 11) return undefined
  const mid = items.slice(1, -1)
  const last = items[items.length - 1]
  const q = new URLSearchParams({
    api: '1',
    origin: items[0].n,
    origin_place_id: items[0].i,
    destination: last.n,
    destination_place_id: last.i,
    travelmode: 'walking',
  })
  if (mid.length) {
    q.set('waypoints', mid.map((i) => i.n).join('|'))
    q.set('waypoint_place_ids', mid.map((i) => i.i).join('|'))
  }
  return `https://www.google.com/maps/dir/?${q.toString()}`
}

/** Swipeable pictures. Ones that no longer load (Google's addresses expire) drop out. */
/** A sharper copy of a shared picture for full screen; the link carries a small one. */
const bigger = (u: string) => u.replace(/-w\d+(-h\d+)?$/, '-w1200')

/** Full-screen pictures: swipe sideways, swipe down or tap × to close. */
export function Full({ urls, start, onClose }: { urls: string[]; start: number; onClose: () => void }) {
  const strip = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState(start)
  const touch = useRef<{ x: number; y: number }>(undefined)
  useLayoutEffect(() => {
    const el = strip.current
    if (el) el.scrollLeft = start * el.clientWidth
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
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
        if (dy > 90 && dy > Math.abs(dx) * 1.5) onClose()
      }}
    >
      <div
        ref={strip}
        className="viewer-strip"
        onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth)))}
      >
        {urls.map((u) => (
          <div className="viewer-slide" key={u}>
            <img
              src={bigger(u)}
              alt=""
              referrerPolicy="no-referrer"
              // If the sharper copy is refused, show the one the link came with.
              onError={(e) => {
                if (e.currentTarget.src !== u) e.currentTarget.src = u
              }}
            />
          </div>
        ))}
      </div>
      <button className="viewer-close" onClick={onClose} aria-label="Close photos">
        ×
      </button>
      {urls.length > 1 && (
        <span className="viewer-count">
          {at + 1} / {urls.length}
        </span>
      )}
    </div>,
    document.body,
  )
}

function Pics({ urls, tall }: { urls: string[]; tall?: boolean }) {
  const [full, setFull] = useState(false)
  const [bad, setBad] = useState<Set<string>>(new Set())
  const [at, setAt] = useState(0)
  const strip = useRef<HTMLDivElement>(null)
  const ok = urls.filter((u) => !bad.has(u))
  if (ok.length === 0) return <div className={`sp-pics none ${tall ? 'tall' : ''}`} />
  return (
    <div className={`sp-pics ${tall ? 'tall' : ''}`}>
      <div
        ref={strip}
        className="sp-strip"
        onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth)))}
      >
        {ok.map((u) => (
          <img
            key={u}
            src={u}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setBad((b) => new Set(b).add(u))}
            // In the detail view, tapping a picture opens it full screen.
            onClick={tall ? () => setFull(true) : undefined}
          />
        ))}
      </div>
      {full && <Full urls={ok} start={at} onClose={() => setFull(false)} />}
      {ok.length > 1 && (
        <div className="sp-dots">
          {ok.map((u, i) => (
            <i key={u} className={i === at ? 'on' : ''} />
          ))}
        </div>
      )}
    </div>
  )
}

function Links({ item }: { item: SharedItem }) {
  return (
    <div className="sp-links">
      <a className="btn small" href={mapsUrl(item)} target="_blank" rel="noreferrer">
        Google Maps
      </a>
      {item.k !== 'shopping' && (
        <a className="btn small tabelog" href={tabelogUrl(item)} target="_blank" rel="noreferrer">
          Tabelog
        </a>
      )}
    </div>
  )
}

/**
 * What someone sees when they open a shared plan link. Everything shown comes
 * from the link itself: no sign-in, no API key, nothing to change.
 */
export function SharedPlan() {
  const [data, setData] = useState<Data | null>(null)
  const [bad, setBad] = useState('')
  const [open, setOpen] = useState<SharedItem | null>(null)
  useEffect(() => {
    const short = location.hash.startsWith(SHORT_HASH.plan)
    ;(short ? readShort(location.hash.slice(SHORT_HASH.plan.length)) : Promise.resolve(location.hash.slice(SHARE_HASH.length)))
      .then(decodeShared)
      .then(setData)
      .catch((e) => setBad(openError(e)))
  }, [])
  const openApp = () => {
    history.replaceState(null, '', location.pathname)
    location.reload()
  }
  return (
    <div className="app shared">
      <header className="top">
        <div>
          <div className="kicker">{data?.t ? 'Shared list' : 'Shared plan'}</div>
          <h1 className={data?.t ? 'sp-title' : ''}>{data?.t ?? 'Where to eat'}</h1>
        </div>
        <Logo size={44} />
      </header>
      <main>
        {bad && <p className="empty">{bad}</p>}
        {!data && !bad && <Loader text="Opening plan…" />}
        {data?.d.map((day) => {
          // Meals first, in order, then the alternatives.
          const isList = !day.date
          const items = isList ? day.items : SLOTS.flatMap((s) => day.items.filter((i) => slotOf(i.s ?? 'alt') === s))
          // A list of one kind of place needs no label on every tile.
          const mixed = new Set(data.d.flatMap((g) => g.items.map((i) => i.k))).size > 1
          const all = isList ? allInMaps(items) : undefined
          return (
            <section key={day.date ?? day.label} className="day">
              <header>
                <h3>{day.date ? dayLabel(day.date, true) : day.label === 'Other' ? 'Elsewhere' : day.label}</h3>
                <span className="hint">{isList ? `${items.length} ${items.length === 1 ? 'place' : 'places'}` : day.city}</span>
              </header>
              {all && (
                <a className="btn small sp-all" href={all} target="_blank" rel="noreferrer">
                  Open all in Google Maps
                </a>
              )}
              <div className="sp-grid">
                {items.map((i) => {
                  const slot = slotOf(i.s ?? 'alt')
                  return (
                    // The whole tile opens the details; swiping the picture still flips through photos.
                    <article
                      key={i.i + (i.s ?? '')}
                      className="sp-tile"
                      role="button"
                      tabIndex={0}
                      onClick={() => setOpen(i)}
                      onKeyDown={(e) => e.key === 'Enter' && setOpen(i)}
                    >
                      <div className="sp-media">
                        <Pics urls={sharedPhotos(i.p)} />
                        {isList ? (
                          mixed && i.k && <span className="sp-slot alt">{KIND[i.k]}</span>
                        ) : (
                          <span className={`sp-slot ${slot === 'alt' ? 'alt' : ''}`}>{slot === 'alt' ? 'Alternative' : SLOT_LABEL[slot]}</span>
                        )}
                        {i.b !== undefined && <span className="sp-reserved">{reservedLabel(i.b)}</span>}
                      </div>
                      <div className="sp-name">{i.n}</div>
                      {(i.y || i.g !== undefined) && <small className="sp-meta">{[i.y, i.g?.toFixed(1)].filter(Boolean).join(' · ')}</small>}
                    </article>
                  )
                })}
              </div>
            </section>
          )
        })}
        {data && <p className="hint sp-tip">Tap a place for the address and links.</p>}
        <button className="link" onClick={openApp}>
          Open Japan Finder
        </button>
      </main>
      {open &&
        createPortal(
          <div className="sheet-backdrop" onClick={() => setOpen(null)}>
            <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={open.n}>
              {sharedPhotos(open.p).length > 0 && <Pics urls={sharedPhotos(open.p)} tall />}
              <h2>{open.n}</h2>
              {(open.y || open.g !== undefined) && (
                <p className="sp-detail-meta">
                  {open.y}
                  {open.g !== undefined && <b>{open.g.toFixed(1)}</b>}
                </p>
              )}
              {open.b !== undefined && <p className="sp-reserved-line">{reservedLabel(open.b)}</p>}
              {open.a && <p className="hint">{open.a}</p>}
              {open.o && <div className="note">{open.o}</div>}
              <Links item={open} />
              <button className="link" onClick={() => setOpen(null)}>
                Close
              </button>
            </div>
          </div>,
          document.body,
        )}
    </div>
  )
}
