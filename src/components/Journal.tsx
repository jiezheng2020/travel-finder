import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { hasCityNote, type CityNotes } from '../notes'
import { timeLabel } from '../plan'
import { photoUrl } from '../places'
import { canUse } from '../usage'
import { MODE_LABEL, dateRange, duration, isEnd, nights, plural, shortDate, sortItems, type ItemKind, type Stop, type Trip, type TripItem } from '../trips'
import type { IconName } from './Icon'
import { Icon } from './Icon'
import { usePhotos } from './NotePhotos'
import { NoteText } from './Notes'
import { markShown } from './Photo'
import { LegIcon, RouteMap } from './RouteMap'
import { TagBadge } from './Trips'

/** One of your own photos, or one from Google. */
type Pic = { own: string } | { place: string; name: string }

const KIND_ICON: Record<ItemKind, IconName> = { stay: 'bed', food: 'food', do: 'star' }

const picsOf = (i: TripItem): Pic[] =>
  i.photos?.length ? i.photos.map((own) => ({ own })) : i.g?.id && i.g.names[0] ? [{ place: i.g.id, name: i.g.names[0] }] : []

/** The picture that stands for a city: the cover you chose, else your own photo, else a sight, a stay or a meal. */
function cityPic(s: Stop, cityNotes: CityNotes): Pic | undefined {
  const cover = cityNotes[s.city]?.cover
  if (cover) return { own: cover }
  const own = s.items.find((i) => i.photos?.length)
  if (own) return { own: own.photos![0] }
  for (const k of ['do', 'stay', 'food'] as const) {
    const i = s.items.find((x) => x.kind === k && picsOf(x).length)
    if (i) return picsOf(i)[0]
  }
  return undefined
}

/** Fills its box with a picture, over a colour that stays when there is none. */
function Backdrop({ pic, tone, apiKey, big }: { pic?: Pic; tone: number; apiKey: string; big?: boolean }) {
  const own = usePhotos(pic && 'own' in pic ? [pic.own] : [])
  const [bad, setBad] = useState('')
  let src: string | undefined
  let seen: string | undefined
  if (pic && 'own' in pic) src = own[pic.own]
  else if (pic && apiKey && bad !== pic.name && canUse('photo')) {
    src = photoUrl(pic.name, apiKey, big ? 1200 : 600)
    // The small size is the one used on the city page, so it counts once for both.
    seen = big ? `${pic.place}#big` : `${pic.place}#0`
  }
  return (
    <span className={`jr-back tone${tone % 5}`}>
      {src && <img src={src} alt="" loading={big ? 'eager' : 'lazy'} onLoad={() => seen && markShown(seen)} onError={() => pic && 'name' in pic && setBad(pic.name)} />}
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

const when = (s: Stop) => [dateRange(s.from, s.to), nights(s.from, s.to) ? plural(nights(s.from, s.to), 'night') : ''].filter(Boolean).join(' · ')

interface Props {
  trip: Trip
  cityNotes: CityNotes
  apiKey: string
  showPhotos: boolean
  /** Open a city's page, to read or change it */
  onOpenStop: (id: string) => void
}

/** The trip as photo cards joined by tickets. Tapping a city starts the full-screen story there. */
export function Journal({ trip, cityNotes, apiKey, showPhotos, onOpenStop }: Props) {
  const [story, setStory] = useState<string | null>(null)
  const { stops } = trip
  const key = showPhotos ? apiKey : ''
  if (stops.length === 0) return <p className="hint">Add a city to start the journal.</p>
  return (
    <div className="jr">
      <button className="btn primary jr-play" onClick={() => setStory('')}>
        Start from the beginning
      </button>
      {stops.map((s, i) => {
        const count = s.items.length
        return (
          <div key={s.id} className="jr-part">
            {i > 0 && <Ticket prev={stops[i - 1]} stop={s} />}
            {isEnd(stops, i) ? (
              <button className="jr-end" onClick={() => onOpenStop(s.id)}>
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
          onOpenStop={(id) => {
            setStory(null)
            onOpenStop(id)
          }}
        />
      )}
    </div>
  )
}

type Slide = { key: string; stop?: Stop; tone: number; pic?: Pic } & (
  | { type: 'cover' }
  | { type: 'city'; prev?: Stop }
  | { type: 'item'; item: TripItem; of?: string }
  | { type: 'notes' }
  | { type: 'onward'; prev: Stop }
)

function slidesOf(trip: Trip, cityNotes: CityNotes): Slide[] {
  const { stops } = trip
  const out: Slide[] = [{ key: 'cover', type: 'cover', tone: 0 }]
  stops.forEach((stop, tone) => {
    const prev = stops[tone - 1]
    if (isEnd(stops, tone)) {
      if (prev) out.push({ key: stop.id, type: 'onward', stop, prev, tone })
      return
    }
    out.push({ key: stop.id, type: 'city', stop, prev, tone, pic: cityPic(stop, cityNotes) })
    for (const item of sortItems(stop.items)) {
      const pics = picsOf(item)
      if (pics.length < 2) out.push({ key: item.id, type: 'item', stop, item, tone, pic: pics[0] })
      else pics.forEach((pic, x) => out.push({ key: `${item.id}#${x}`, type: 'item', stop, item, tone, pic, of: `${x + 1} / ${pics.length}` }))
    }
    if (hasCityNote(cityNotes[stop.city])) out.push({ key: stop.id + '#notes', type: 'notes', stop, tone })
  })
  return out
}

/** Full screen, one moment at a time: tap the right side to go on, the left to go back. */
function Story({ trip, start, cityNotes, apiKey, onClose, onOpenStop }: Omit<Props, 'showPhotos'> & { start: string; onClose: () => void }) {
  const slides = slidesOf(trip, cityNotes)
  const [at, setAt] = useState(() => Math.max(0, slides.findIndex((s) => s.type === 'city' && s.stop?.id === start)))
  const touch = useRef<{ x: number; y: number }>(undefined)
  const box = useRef<HTMLDivElement>(null)
  // The trip can change on another device while this is open.
  const now = Math.min(at, slides.length - 1)
  const s = slides[now]
  const go = (by: number) => {
    if (now + by >= slides.length) onClose()
    else setAt(Math.max(0, now + by))
  }
  useEffect(() => box.current?.focus(), [])

  // One bar per city, so a long trip doesn't turn into a row of specks.
  const part = slides.filter((x) => x.stop?.id === s.stop?.id)
  const inPart = part.indexOf(s)
  return createPortal(
    <div
      ref={box}
      className="story"
      role="dialog"
      aria-label={trip.title}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') go(1)
        else if (e.key === 'ArrowLeft') go(-1)
        else if (e.key === 'Escape') onClose()
      }}
      onTouchStart={(e) => (touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
      onTouchEnd={(e) => {
        const t = touch.current
        touch.current = undefined
        if (!t) return
        const dx = e.changedTouches[0].clientX - t.x
        const dy = e.changedTouches[0].clientY - t.y
        if (dy > 90 && dy > Math.abs(dx) * 1.5) onClose()
        else if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1)
      }}
    >
      <Backdrop key={s.key} pic={s.pic} tone={s.tone} apiKey={apiKey} big />
      <button className="story-tap back" onClick={() => go(-1)} aria-label="Back" />
      <button className="story-tap" onClick={() => go(1)} aria-label={now === slides.length - 1 ? 'Finish' : 'Next'} />

      <div className="story-top">
        <div className="story-bars" aria-hidden="true">
          {part.map((x, i) => (
            <i key={x.key} className={i <= inPart ? 'on' : ''} />
          ))}
        </div>
        <div className="story-head">
          <span>{s.type === 'cover' ? '' : s.type === 'city' || s.type === 'onward' ? trip.title : s.stop!.city}</span>
          <button className="story-close" onClick={onClose} aria-label="Close">
            <Icon name="close" size={20} />
          </button>
        </div>
      </div>

      <div className={`story-text ${s.pic ? '' : 'plain'}`} key={s.key + 't'}>
        {s.type === 'cover' && (
          <>
            <RouteMap stops={trip.stops} />
            <h2>{trip.title}</h2>
            <p>{dateRange(trip.stops[0]?.from, trip.stops.reduce((m, x) => (x.to > m ? x.to : m), ''))}</p>
          </>
        )}
        {s.type === 'city' && (
          <>
            {s.prev && <Ticket prev={s.prev} stop={s.stop!} />}
            <h2>{s.stop!.city}</h2>
            <p>{when(s.stop!)}</p>
          </>
        )}
        {s.type === 'onward' && (
          <>
            <Ticket prev={s.prev} stop={s.stop!} />
            <h2>On to {s.stop!.city}</h2>
            <p>{shortDate(s.stop!.from)}</p>
          </>
        )}
        {s.type === 'item' && (
          <>
            {!s.pic && <Icon name={KIND_ICON[s.item.kind]} size={44} />}
            <p className="story-when">
              {[
                s.item.kind === 'stay' ? dateRange(s.item.date, s.item.to) : s.item.date && shortDate(s.item.date),
                s.item.kind !== 'stay' && timeLabel(s.item.time),
                s.of && `Photo ${s.of}`,
                s.item.example && 'Example',
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
            <h3>{s.item.name}</h3>
            <TagBadge tag={s.item.tag} />
            {s.item.note && (
              <p className="story-note">
                <NoteText text={s.item.note} />
              </p>
            )}
          </>
        )}
        {s.type === 'notes' && (
          <>
            <h3>Next time in {s.stop!.city}</h3>
            {(
              [
                ['Do', cityNotes[s.stop!.city]?.do],
                ['Skip', cityNotes[s.stop!.city]?.dont],
                ['Tips', cityNotes[s.stop!.city]?.tips],
              ] as const
            ).map(
              ([label, text]) =>
                text && (
                  <p key={label} className="story-note">
                    <b>{label}</b>
                    <br />
                    {text}
                  </p>
                ),
            )}
          </>
        )}
        {s.stop && s.type !== 'onward' && (
          <button className="story-open" onClick={() => onOpenStop(s.stop!.id)}>
            Open {s.stop.city}
          </button>
        )}
      </div>
    </div>,
    document.body,
  )
}
