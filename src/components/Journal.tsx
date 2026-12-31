import { createContext, useContext, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CITY_FIELDS, hasCityNote, mapsSearchUrl, shortHost, type CityNotes } from '../notes'
import { timeLabel } from '../plan'
import { photoUrl } from '../places'
import { canUse } from '../usage'
import { KINDS, MODE_LABEL, dateRange, duration, isEnd, nights, picCaption, picsOf, plural, shortDate, sortItems, type Pic, type Stop, type Trip, type TripItem } from '../trips'
import { Icon } from './Icon'
import { usePhotos } from './NotePhotos'
import { NoteText } from './Notes'
import { markShown } from './Photo'
import { Lines } from './Notes'
import { LegIcon } from './RouteMap'
import { KIND, TagBadge } from './Trips'

/** The picture that stands for a city: the cover you chose, else your own photo, else Google's of the city or of a place there. */
export function cityPic(s: Stop, cityNotes: CityNotes): Pic | undefined {
  const cover = cityNotes[s.city]?.cover
  if (cover) return { own: cover }
  if (s.pub) return { url: s.pub }
  const own = s.items.find((i) => i.photos?.length)
  if (own) return { own: own.photos![0] }
  if (s.g?.names.length) return { place: s.g.id, name: s.g.names[0], n: 0 }
  for (const k of ['do', 'stay', 'food'] as const) {
    const i = s.items.find((x) => x.kind === k && picsOf(x, s).length)
    if (i) return picsOf(i, s)[0]
  }
  return undefined
}

/** Asks for new photo references when Google's have expired. */
const ignore = () => {}
const StaleContext = createContext<(placeId: string) => void>(ignore)

/** Fills its box with a picture, over a colour that stays when there is none. */
export function Backdrop({ pic, tone, apiKey, big }: { pic?: Pic; tone: number; apiKey: string; big?: boolean }) {
  const onStale = useContext(StaleContext)
  const own = usePhotos(pic && 'own' in pic ? [pic.own] : [])
  const [bad, setBad] = useState('')
  let src: string | undefined
  let seen: string | undefined
  if (pic && 'own' in pic) src = own[pic.own]
  else if (pic && 'url' in pic) src = bad === pic.url ? undefined : pic.url
  else if (pic && apiKey && bad !== pic.name && canUse('photo')) {
    src = photoUrl(pic.name, apiKey, big ? 1200 : 600)
    // The small size is the one used on the city page, so it counts once for both.
    seen = big ? `${pic.place}#${pic.n}big` : `${pic.place}#${pic.n}`
  }
  return (
    <span className={`jr-back tone${tone % 5}`}>
      {src && <img src={src} alt="" referrerPolicy="no-referrer" loading={big ? 'eager' : 'lazy'} onLoad={() => seen && markShown(seen)} onError={() => {
            if (pic && 'url' in pic) setBad(pic.url)
            if (!pic || !('name' in pic)) return
            setBad(pic.name)
            onStale(pic.place)
          }} />}
    </span>
  )
}

/** How you got there, as a ticket. */
function Ticket({ prev, stop }: { prev: Stop; stop: Stop }) {
  const l = stop.leg
  return (
    <span className="jr-ticket">
      <b>{l?.from ?? prev.city}</b>
      <span className="jr-mode">
        <LegIcon mode={l?.mode} size={16} />
      </span>
      <b>{l?.to ?? stop.city}</b>
      <small>{[l?.name ?? (l?.mode && MODE_LABEL[l.mode]), duration(l?.mins)].filter(Boolean).join(' · ')}</small>
    </span>
  )
}

export const when = (s: Stop) => [dateRange(s.from, s.to), nights(s.from, s.to) ? plural(nights(s.from, s.to), 'night') : ''].filter(Boolean).join(' · ')

interface Props {
  trip: Trip
  cityNotes: CityNotes
  apiKey: string
  showPhotos: boolean
  /** Open a city's page, to read or change it. Left out for someone else's trip. */
  onOpenStop?: (id: string) => void
  /** A Google photo no longer loads */
  onStale?: (placeId: string) => void
}

/** The trip as photo cards joined by tickets. Tapping a city opens it full screen; swipe for the next one. */
export function Journal({ trip, cityNotes, apiKey, showPhotos, onOpenStop, onStale }: Props) {
  const [story, setStory] = useState<string | null>(null)
  const { stops } = trip
  const key = showPhotos ? apiKey : ''
  if (stops.length === 0) return <p className="hint">Add a city to start the journal.</p>
  return (
    <StaleContext value={onStale ?? ignore}>
    <div className="jr">
      {stops.map((s, i) => {
        const count = s.items.length
        return (
          <div key={s.id} className="jr-part">
            {i > 0 && <Ticket prev={stops[i - 1]} stop={s} />}
            {isEnd(stops, i) ? (
              <button className="jr-end" disabled={!onOpenStop} onClick={() => onOpenStop?.(s.id)}>
                {s.city}
              </button>
            ) : (
              <button className="jr-card" onClick={() => setStory(s.id)}>
                <Backdrop pic={cityPic(s, cityNotes)} tone={i} apiKey={key} />
                <span className="jr-card-text">
                  <b>{s.city}</b>
                  <small>{when(s)}</small>
                  {count > 0 && <small>{plural(count, 'place')}</small>}
                </span>
              </button>
            )}
          </div>
        )
      })}
      {story !== null && (
        <Story
          trip={trip}
          start={story}
          cityNotes={cityNotes}
          apiKey={key}
          onClose={() => setStory(null)}
          onOpenStop={
            onOpenStop &&
            ((id) => {
              setStory(null)
              onOpenStop(id)
            })
          }
        />
      )}
    </div>
    </StaleContext>
  )
}

/** One place, large: its photos, your tag and note. Tap to go through the photos and back out. */
function Moment({ item, stop, tone, apiKey, onClose, onOpenStop }: { item: TripItem; stop: Stop; tone: number; apiKey: string; onClose: () => void; onOpenStop?: () => void }) {
  const pics = picsOf(item, stop)
  const [at, setAt] = useState(0)
  const on = at + 1 < pics.length
  return (
    <div className="moment" role="dialog" aria-label={item.name}>
      <Backdrop key={at} pic={pics[at]} tone={tone} apiKey={apiKey} big />
      <button className="moment-tap" onClick={() => (on ? setAt(at + 1) : onClose())} aria-label={on ? 'Next photo' : `Back to ${stop.city}`} />
      <button className="story-close" onClick={onClose} aria-label={`Close ${item.name}`}>
        <Icon name="close" size={20} />
      </button>
      <div className="moment-text">
        <p>{[whenItem(item), pics.length > 1 && `${at + 1} / ${pics.length}`].filter(Boolean).join(' · ')}</p>
        <h3>{item.name}</h3>
        {picCaption(item, stop) && <p className="pic-caption">{picCaption(item, stop)}</p>}
        <TagBadge tag={item.tag} />
        {item.note && (
          <p className="moment-note">
            <NoteText text={item.note} />
          </p>
        )}
        <span className="moment-links">
          {item.url && (
            <a className="story-open" href={item.url} target="_blank" rel="noreferrer">
              {shortHost(item.url)} ↗
            </a>
          )}
          {!item.example && (
            <a className="story-open" href={mapsSearchUrl(item.name, stop.city)} target="_blank" rel="noreferrer">
              Maps ↗
            </a>
          )}
          {onOpenStop && (
            <button className="story-open" onClick={onOpenStop}>
              Edit in {stop.city}
            </button>
          )}
        </span>
      </div>
    </div>
  )
}

export const whenItem = (i: TripItem) =>
  [i.kind === 'stay' ? dateRange(i.date, i.to) : i.date && shortDate(i.date), i.kind !== 'stay' && timeLabel(i.time), i.example && 'Example'].filter(Boolean).join(' · ')

/** Full screen, one page per city with everything in it. Swipe sideways to travel on. */
export function Story({ trip, start, cityNotes, apiKey, onClose, onOpenStop }: Omit<Props, 'showPhotos' | 'onStale'> & { start: string; onClose: () => void }) {
  const { stops } = trip
  const pages = stops.map((stop, i) => ({ stop, i })).filter(({ i }) => !isEnd(stops, i))
  const [at, setAt] = useState(() => Math.max(0, pages.findIndex((x) => x.stop.id === start)))
  const [open, setOpen] = useState<{ stop: Stop; item: TripItem; tone: number } | null>(null)
  const strip = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = strip.current
    if (el) el.scrollLeft = at * el.clientWidth
    el?.focus()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const go = (i: number) => {
    const el = strip.current
    if (el && i >= 0 && i < pages.length) el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' })
  }
  return createPortal(
    <div
      className="story"
      role="dialog"
      aria-label={trip.title}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          if (open) setOpen(null)
          else onClose()
        } else if (!open && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
          e.preventDefault()
          go(at + (e.key === 'ArrowRight' ? 1 : -1))
        }
      }}
    >
      <div ref={strip} className="story-strip" tabIndex={-1} onScroll={(e) => setAt(Math.round(e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth)))}>
        {pages.map(({ stop, i }, n) => {
          const next = stops[i + 1]
          const cn = cityNotes[stop.city]
          return (
            <section key={stop.id} className="story-page" aria-label={stop.city}>
              <div className="story-hero">
                <Backdrop pic={cityPic(stop, cityNotes)} tone={i} apiKey={apiKey} />
                <div className="story-hero-text">
                  <h2>{stop.city}</h2>
                  <p>{when(stop)}</p>
                </div>
              </div>
              {KINDS.map((k) => {
                const list = sortItems(stop.items).filter((x) => x.kind === k)
                if (!list.length) return null
                return (
                  <div key={k} className="story-group">
                    <h3>
                      <Icon name={KIND[k].icon} size={18} />
                      {KIND[k].head}
                    </h3>
                    <div className="story-grid">
                      {list.map((item) => (
                        <button key={item.id} className="story-tile" onClick={() => setOpen({ stop, item, tone: i })}>
                          <span className="story-tile-pic">
                            <Backdrop pic={picsOf(item, stop)[0]} tone={i} apiKey={apiKey} />
                            {!picsOf(item, stop).length && <Icon name={KIND[k].icon} size={26} />}
                            <TagBadge tag={item.tag} />
                          </span>
                          <span className={`story-tile-name ${item.example ? 'example' : ''}`}>{item.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )
              })}
              {hasCityNote(cn) && (
                <div className="story-group">
                  <h3>
                    <Icon name="note" size={18} />
                    Takeaways
                  </h3>
                  {CITY_FIELDS.map(
                    (f) =>
                      cn![f.key] && (
                        <p key={f.key} className={`know-line ${f.key}`}>
                          <b>{f.label}</b>
                          <Lines text={cn![f.key]!} />
                        </p>
                      ),
                  )}
                </div>
              )}
              {next && (
                <button className="story-next" disabled={n + 1 >= pages.length && !onOpenStop} onClick={() => (n + 1 < pages.length ? go(n + 1) : onOpenStop?.(next.id))}>
                  <Ticket prev={stop} stop={next} />
                  <span>
                    {next.city}
                    {(n + 1 < pages.length || onOpenStop) && ' ›'}
                  </span>
                </button>
              )}
            </section>
          )
        })}
      </div>
      {/* Shown for a mouse only; on a phone you swipe. */}
      {at > 0 && (
        <button className="story-arrow prev" onClick={() => go(at - 1)} aria-label="Previous city">
          ‹
        </button>
      )}
      {at < pages.length - 1 && (
        <button className="story-arrow next" onClick={() => go(at + 1)} aria-label="Next city">
          ›
        </button>
      )}
      <div className="story-top">
        <div className="story-bars">
          {pages.map(({ stop }, i) => (
            <button key={stop.id} className={i === at ? 'on' : ''} onClick={() => go(i)} aria-label={stop.city} />
          ))}
        </div>
        <button className="story-close" onClick={onClose} aria-label="Close journal">
          <Icon name="close" size={20} />
        </button>
      </div>
      {open && <Moment key={open.item.id} {...open} apiKey={apiKey} onClose={() => setOpen(null)} onOpenStop={onOpenStop && (() => onOpenStop(open.stop.id))} />}
    </div>,
    document.body,
  )
}
