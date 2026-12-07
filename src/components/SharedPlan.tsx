import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { tabelogSearchUrl } from '../links'
import { SHARE_HASH, SLOTS, SLOT_LABEL, dayLabel, reservedLabel, decodeShared, sharedPhotos, slotOf, type SharedItem, type SharedPlan as Data } from '../plan'
import { Loader, Logo } from './Logo'

const mapsUrl = (i: SharedItem) =>
  `https://www.google.com/maps/search/?${new URLSearchParams({ api: '1', query: i.n, query_place_id: i.i }).toString()}`

const tabelogUrl = (i: SharedItem) => i.t ?? tabelogSearchUrl(i.j ?? i.n, i.r)

/** Swipeable pictures. Ones that no longer load (Google's addresses expire) drop out. */
function Pics({ urls, tall }: { urls: string[]; tall?: boolean }) {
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
          <img key={u} src={u} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBad((b) => new Set(b).add(u))} />
        ))}
      </div>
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
      <a className="btn small tabelog" href={tabelogUrl(item)} target="_blank" rel="noreferrer">
        Tabelog
      </a>
    </div>
  )
}

/**
 * What someone sees when they open a shared plan link. Everything shown comes
 * from the link itself: no sign-in, no API key, nothing to change.
 */
export function SharedPlan() {
  const [data, setData] = useState<Data | null>(null)
  const [bad, setBad] = useState(false)
  const [open, setOpen] = useState<SharedItem | null>(null)
  useEffect(() => {
    decodeShared(location.hash.slice(SHARE_HASH.length))
      .then(setData)
      .catch(() => setBad(true))
  }, [])
  const openApp = () => {
    history.replaceState(null, '', location.pathname)
    location.reload()
  }
  return (
    <div className="app shared">
      <header className="top">
        <div>
          <div className="kicker">Shared plan</div>
          <h1>Where to eat</h1>
        </div>
        <Logo size={44} />
      </header>
      <main>
        {bad && <p className="empty">This link is incomplete. Ask for it to be sent again.</p>}
        {!data && !bad && <Loader text="Opening plan…" />}
        {data?.d.map((day) => {
          // Meals first, in order, then the alternatives.
          const items = SLOTS.flatMap((s) => day.items.filter((i) => slotOf(i.s) === s))
          return (
            <section key={day.date} className="day">
              <header>
                <h3>{dayLabel(day.date, true)}</h3>
                {day.city && <span className="hint">{day.city}</span>}
              </header>
              <div className="sp-grid">
                {items.map((i) => {
                  const slot = slotOf(i.s)
                  return (
                    // The whole tile opens the details; swiping the picture still flips through photos.
                    <article
                      key={i.i + slot}
                      className="sp-tile"
                      role="button"
                      tabIndex={0}
                      onClick={() => setOpen(i)}
                      onKeyDown={(e) => e.key === 'Enter' && setOpen(i)}
                    >
                      <div className="sp-media">
                        <Pics urls={sharedPhotos(i.p)} />
                        <span className={`sp-slot ${slot === 'alt' ? 'alt' : ''}`}>{slot === 'alt' ? 'Alternative' : SLOT_LABEL[slot]}</span>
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
        {data && <p className="hint sp-tip">Tap a place for the address, Google Maps and Tabelog.</p>}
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
