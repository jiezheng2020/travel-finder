import { useContext, useEffect, useRef, useState } from 'react'
import { NotesContext, mapsSearchUrl, shortHost, today, type CityNotes } from '../notes'
import { timeLabel } from '../plan'
import { findCity, findPhotos, refreshPhotos } from '../places'
import { useStored } from '../storage'
import {
  KINDS,
  MODES,
  MODE_LABEL,
  TAGS,
  TAG_LABEL,
  cleanUrl,
  countriesOf,
  countryOf,
  dateRange,
  decodeTrip,
  duration,
  isEnd,
  knownCity,
  mergeTrip,
  newNotes,
  newId,
  nights,
  picCaption,
  picsOf,
  plural,
  shortDate,
  sortItems,
  sortStops,
  tripFacts,
  type ItemKind,
  type Leg,
  type Stop,
  type Tag,
  type Trip,
  type TripItem,
  type TripLink,
  type Trips,
} from '../trips'
import type { IconName } from './Icon'
import { Icon } from './Icon'
import { NotePhotos, PhotoPicker, dropPhotos } from './NotePhotos'
import { CityNoteSheet, Takeaways, NoteText } from './Notes'
import { Photo, Thumb } from './Photo'
import { Sheet } from './Plan'
import { Journal } from './Journal'
import { ShareTripSheet } from './SharedTrip'
import { LegIcon, RouteMap } from './RouteMap'

export const KIND: Record<ItemKind, { icon: IconName; head: string; one: string; add: string; name: string; note: string }> = {
  stay: { icon: 'bed', head: 'Where we stayed', one: 'stay', add: 'Add a stay', name: 'Hotel or BnB name', note: 'e.g. great onsen, 5 min to the station, tiny rooms' },
  food: { icon: 'food', head: 'Where we ate', one: 'meal', add: 'Add a meal', name: 'Restaurant, café or bar', note: 'e.g. get the omakase, book two weeks ahead' },
  do: { icon: 'star', head: 'What we did', one: 'thing', add: 'Add something we did', name: 'Sight, activity or shop', note: 'e.g. go for sunset, skip the gift shop' },
}

export function TagBadge({ tag }: { tag?: Tag }) {
  return tag ? <span className={`trip-tag ${tag}`}>{TAG_LABEL[tag]}</span> : null
}

/** A delete button that asks once more before it acts. */
function DeleteButton({ label, onDelete }: { label: string; onDelete: () => void }) {
  const [sure, setSure] = useState(false)
  return (
    <button className="btn danger" onClick={() => (sure ? onDelete() : setSure(true))}>
      {sure ? 'Tap again to delete' : label}
    </button>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="label city-field">
      {label}
      {children}
    </label>
  )
}

/** Leave out empty text, so a cleared box doesn't linger as "". */
const opt = (s: string) => s.trim() || undefined

// ---- Sheets ------------------------------------------------------------

/** Add or change a stay, a meal or something you did. */
function ItemSheet({ item, stop, onSave, onDelete, onClose }: { item: TripItem; stop: Stop; onSave: (i: TripItem) => void; onDelete?: () => void; onClose: () => void }) {
  const uid = useContext(NotesContext)?.uid
  const [d, setD] = useState(item)
  const set = (p: Partial<TripItem>) => setD((x) => ({ ...x, ...p }))
  const [url, setUrl] = useState(item.url ?? '')
  const before = item.photos ?? []
  const photos = d.photos ?? []
  const badUrl = !!url.trim() && !cleanUrl(url)
  // Closing without saving drops photos added in this sheet; saving drops the ones removed.
  const close = () => {
    dropPhotos(photos.filter((id) => !before.includes(id)), uid)
    onClose()
  }
  const save = () => {
    const name = d.name.trim()
    if (!name || badUrl) return
    // A renamed place needs its own pictures, not those of the old name.
    const photoOf = opt(d.photoOf ?? '')
    const g = name === item.name && photoOf === item.photoOf ? d.g : undefined
    onSave({ ...d, name, url: cleanUrl(url), note: opt(d.note ?? ''), photos: photos.length ? photos : undefined, photoOf, g, pic: name === item.name && cleanUrl(url) === cleanUrl(item.url ?? '') ? d.pic : undefined, example: undefined })
    dropPhotos(before.filter((id) => !photos.includes(id)), uid)
    onClose()
  }
  const k = KIND[d.kind]
  return (
    <Sheet title={item.name || k.add} hint={item.example ? 'This is an example. Type over it, or delete it.' : stop.city} onClose={close}>
      <Field label="Name">
        <input className="input" autoFocus={!item.name} placeholder={k.name} value={d.name} onChange={(e) => set({ name: e.target.value })} />
      </Field>
      <div className="label">Review</div>
      <div className="chips">
        {TAGS.map((t) => (
          <button key={t} className={`chip tag-chip ${t} ${d.tag === t ? 'on' : ''}`} onClick={() => set({ tag: d.tag === t ? undefined : t })}>
            {TAG_LABEL[t]}
          </button>
        ))}
      </div>
      <textarea className="input" rows={3} aria-label="Notes" placeholder={k.note} value={d.note ?? ''} onChange={(e) => set({ note: e.target.value })} />
      <PhotoPicker ids={photos} onChange={(ids) => set({ photos: ids })} />
      {!!d.g?.names.length && (
        <p className="hint">
          Showing photos from Google.{' '}
          <button className="link inline" onClick={() => set({ g: { id: '', names: [] } })}>
            Wrong place? Remove them
          </button>
        </p>
      )}
      <div className="two">
        <Field label={d.kind === 'stay' ? 'Check in' : 'Day'}>
          <input className="input" type="date" value={d.date ?? ''} onChange={(e) => set({ date: e.target.value || undefined })} />
        </Field>
        {d.kind === 'stay' ? (
          <Field label="Check out">
            <input className="input" type="date" value={d.to ?? ''} min={d.date} onChange={(e) => set({ to: e.target.value || undefined })} />
          </Field>
        ) : (
          <Field label="Time">
            <input className="input" type="time" value={d.time ?? ''} onChange={(e) => set({ time: e.target.value || undefined })} />
          </Field>
        )}
      </div>
      <Field label="Link">
        <input className="input" type="url" inputMode="url" placeholder={d.kind === 'stay' ? 'Booking.com, Trip.com or Airbnb' : 'Website or listing'} value={url} onChange={(e) => setUrl(e.target.value)} />
      </Field>
      {!photos.length && (
        <Field label="Show Google photos of">
          <input className="input" placeholder="The name above, or e.g. the neighbourhood" value={d.photoOf ?? ''} onChange={(e) => set({ photoOf: e.target.value })} />
        </Field>
      )}
      {badUrl && <p className="error">That doesn't look like a web link.</p>}
      <div className="row">
        {onDelete && (
          <DeleteButton
            label="Delete"
            onDelete={() => {
              onDelete()
              dropPhotos([...new Set([...before, ...photos])], uid)
              onClose()
            }}
          />
        )}
        <button className="btn primary" onClick={save} disabled={!d.name.trim() || badUrl}>
          Save
        </button>
      </div>
    </Sheet>
  )
}

/** Add or change a city on the route. */
function StopSheet({ stop, apiKey, onSave, onDelete, onClose }: { stop?: Stop; apiKey: string; onSave: (s: Stop) => void; onDelete?: () => void; onClose: () => void }) {
  const [city, setCity] = useState(stop?.city ?? '')
  const [country, setCountry] = useState((stop && countryOf(stop)) ?? '')
  const [from, setFrom] = useState(stop?.from ?? '')
  const [to, setTo] = useState(stop?.to ?? '')
  const [busy, setBusy] = useState(false)
  const ok = !!city.trim() && !!from && !!to && to >= from
  const save = async () => {
    const name = city.trim()
    let loc = name === stop?.city ? stop.loc : undefined
    loc ??= knownCity(name)?.loc
    if (!loc && apiKey) {
      setBusy(true)
      loc = await findCity(apiKey, name).catch(() => undefined)
      setBusy(false)
    }
    const land = country.trim() || undefined
    const { loc: _old, country: _was, ...rest } = stop ?? { id: newId(), items: [] }  as Partial<Stop> & Pick<Stop, 'id' | 'items'>
    onSave({ ...rest, g: name === stop?.city ? rest.g : undefined, city: name, from, to, ...(loc ? { loc } : {}), ...(land && land !== knownCity(name)?.country ? { country: land } : {}) })
    onClose()
  }
  return (
    <Sheet title={stop ? stop.city : 'Add a city'} hint="Cities are listed in date order." onClose={onClose}>
      <Field label="City">
        <input className="input" autoFocus={!stop} placeholder="e.g. Kyoto" value={city} onChange={(e) => {
          setCity(e.target.value)
          const known = knownCity(e.target.value)
          if (known) setCountry(known.country)
        }} />
      </Field>
      <Field label="Country">
        <input className="input" placeholder="e.g. Japan" value={country} onChange={(e) => setCountry(e.target.value)} />
      </Field>
      <div className="two">
        <Field label="Arrived">
          <input
            className="input"
            type="date"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value)
              if (!to || to < e.target.value) setTo(e.target.value)
            }}
          />
        </Field>
        <Field label="Left">
          <input className="input" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
        </Field>
      </div>
      <div className="row">
        {onDelete && (
          <DeleteButton
            label="Delete city"
            onDelete={() => {
              onDelete()
              onClose()
            }}
          />
        )}
        <button className="btn primary" disabled={!ok || busy} onClick={save}>
          {busy ? 'Finding it…' : 'Save'}
        </button>
      </div>
    </Sheet>
  )
}

/** How you got from one city to the next. */
function LegSheet({ prev, stop, onSave, onClose }: { prev: Stop; stop: Stop; onSave: (l: Leg | undefined) => void; onClose: () => void }) {
  const [d, setD] = useState<Leg>(stop.leg ?? {})
  const [h, setH] = useState(d.mins ? String(Math.floor(d.mins / 60)) : '')
  const [m, setM] = useState(d.mins ? String(d.mins % 60) : '')
  const set = (p: Partial<Leg>) => setD((x) => ({ ...x, ...p }))
  const save = () => {
    const mins = (Number(h) || 0) * 60 + (Number(m) || 0)
    const l: Leg = { mode: d.mode, name: opt(d.name ?? ''), from: opt(d.from ?? ''), to: opt(d.to ?? ''), dep: d.dep, arr: d.arr, mins: mins || undefined, note: opt(d.note ?? '') }
    onSave(Object.values(l).some(Boolean) ? l : undefined)
    onClose()
  }
  const digits = (s: string) => s.replace(/\D/g, '').slice(0, 2)
  return (
    <Sheet title={`${prev.city} to ${stop.city}`} hint={shortDate(stop.from)} onClose={onClose}>
      <div className="chips wrap">
        {MODES.map((x) => (
          <button key={x} className={`chip with-icon ${d.mode === x ? 'on' : ''}`} onClick={() => set({ mode: d.mode === x ? undefined : x })}>
            <Icon name={x} size={15} />
            {MODE_LABEL[x]}
          </button>
        ))}
      </div>
      <div className="two">
        <Field label="Hours">
          <input className="input" inputMode="numeric" placeholder="1" value={h} onChange={(e) => setH(digits(e.target.value))} />
        </Field>
        <Field label="Minutes">
          <input className="input" inputMode="numeric" placeholder="35" value={m} onChange={(e) => setM(digits(e.target.value))} />
        </Field>
      </div>
      <Field label="Flight or train">
        <input className="input" placeholder="e.g. JAL511" value={d.name ?? ''} onChange={(e) => set({ name: e.target.value })} />
      </Field>
      <div className="two">
        <Field label="From">
          <input className="input" placeholder="HND" value={d.from ?? ''} onChange={(e) => set({ from: e.target.value })} />
        </Field>
        <Field label="To">
          <input className="input" placeholder="CTS" value={d.to ?? ''} onChange={(e) => set({ to: e.target.value })} />
        </Field>
      </div>
      <div className="two">
        <Field label="Left at">
          <input className="input" type="time" value={d.dep ?? ''} onChange={(e) => set({ dep: e.target.value || undefined })} />
        </Field>
        <Field label="Arrived at">
          <input className="input" type="time" value={d.arr ?? ''} onChange={(e) => set({ arr: e.target.value || undefined })} />
        </Field>
      </div>
      <Field label="Notes">
        <textarea className="input" rows={2} value={d.note ?? ''} onChange={(e) => set({ note: e.target.value })} />
      </Field>
      <div className="row">
        <button className="btn primary" onClick={save}>
          Save
        </button>
      </div>
    </Sheet>
  )
}

function TitleSheet({ trip, onSave, onDelete, onClose }: { trip?: Trip; onSave: (title: string) => void; onDelete?: () => void; onClose: () => void }) {
  const [title, setTitle] = useState(trip?.title ?? '')
  return (
    <Sheet title={trip ? 'Edit trip' : 'New trip'} onClose={onClose}>
      <Field label="Name">
        <input className="input" autoFocus={!trip} placeholder="e.g. Japan 2026" value={title} onChange={(e) => setTitle(e.target.value)} />
      </Field>
      <div className="row">
        {onDelete && (
          <DeleteButton
            label="Delete trip"
            onDelete={() => {
              onDelete()
              onClose()
            }}
          />
        )}
        <button
          className="btn primary"
          disabled={!title.trim()}
          onClick={() => {
            onSave(title.trim())
            onClose()
          }}
        >
          Save
        </button>
      </div>
    </Sheet>
  )
}

// ---- City page ---------------------------------------------------------

function ItemRow({ item, stop, apiKey, showPhotos, onEdit, onStale }: { item: TripItem; stop: Stop; apiKey: string; showPhotos: boolean; onEdit: () => void; onStale: (placeId: string) => void }) {
  const k = KIND[item.kind]
  // The booking page may take its picture down; Google's stand in for it then.
  const [gone, setGone] = useState('')
  const own = item.photos ?? []
  const listing = item.kind === 'stay' && !own.length && item.pic !== gone && showPhotos ? item.pic : undefined
  const shown = { ...item, pic: undefined }
  const google = listing ? [] : picsOf(shown, stop, 5).flatMap((p) => ('name' in p ? [p] : []))
  const caption = listing ? '' : picCaption(shown, stop)
  const when =
    item.kind === 'stay'
      ? [dateRange(item.date, item.to), nights(item.date, item.to) ? plural(nights(item.date, item.to), 'night') : ''].filter(Boolean).join(' · ')
      : [item.date && shortDate(item.date), timeLabel(item.time)].filter(Boolean).join(' · ')
  const wide = !!listing || (item.kind === 'stay' && google.length > 0)
  return (
    <article className={`trip-item ${item.kind} ${item.example ? 'example' : ''}`}>
      {listing ? (
        <img className="trip-listing" src={listing} alt="" referrerPolicy="no-referrer" loading="lazy" onError={() => setGone(listing)} />
      ) : wide ? (
        // Remounts with fresh photo references, so an expired one doesn't stay blank.
        <Photo key={google[0].name} placeId={`${google[0].place}@${google[0].n}`} photoNames={google.map((p) => p.name)} apiKey={apiKey} auto={showPhotos} onBad={() => onStale(google[0].place)} />
      ) : null}
      <div className="trip-item-row">
        {!wide &&
          (own.length ? (
            <NotePhotos ids={[own[0]]} />
          ) : google.length && showPhotos ? (
            <button className="trip-thumb" onClick={onEdit} aria-label={`Edit ${item.name}`}>
              <Thumb key={google[0].name} className="trip-thumb-img" placeId={`${google[0].place}@${google[0].n}`} photoName={google[0].name} apiKey={apiKey} onBad={() => onStale(google[0].place)} />
            </button>
          ) : (
            <button className="trip-thumb icon" onClick={onEdit} aria-label={`Edit ${item.name}`}>
              <Icon name={k.icon} size={22} />
            </button>
          ))}
        <div className="trip-item-main">
          <button className="trip-item-head" onClick={onEdit}>
            <b>{item.name}</b>
            {item.example && <span className="trip-example">Example</span>}
          </button>
          {when && <small>{when}</small>}
          {caption && <small>{caption}</small>}
          {(item.tag || item.note) && (
            <span className="trip-review" onClick={onEdit}>
              <TagBadge tag={item.tag} />
              {item.note && (
                <span className="note-text">
                  <NoteText text={item.note} />
                </span>
              )}
            </span>
          )}
          <span className="trip-links">
            {!item.tag && !item.note && (
              <button className="link" onClick={onEdit}>
                + Review
              </button>
            )}
            {item.url && (
              <a href={item.url} target="_blank" rel="noreferrer">
                {shortHost(item.url)} ↗
              </a>
            )}
            {!item.example && (
              <a href={mapsSearchUrl(item.name, stop.city)} target="_blank" rel="noreferrer">
                Maps ↗
              </a>
            )}
          </span>
        </div>
      </div>
      {own.length > 1 && <NotePhotos ids={own.slice(1)} />}
    </article>
  )
}

/** Airbnb homes aren't on Google, so a search by name would show some other place. They get a photo of the area. */
const onGoogle = (i: TripItem) => !i.example && (!!i.photoOf || !/airbnb/i.test(`${i.name} ${i.url ?? ''}`))

/**
 * Looks up photos once per city and per place, by name; the answer is kept with
 * the trip. Returns a way to ask for new ones, since Google's references expire.
 */
function usePhotoLookup(trip: Trip, setTrip: (f: (t: Trip) => Trip) => void, apiKey: string, on: boolean) {
  const asked = useRef(new Set<string>())
  const setStops = (f: (s: Stop) => Stop) => setTrip((t) => ({ ...t, stops: t.stops.map(f) }))
  const setItems = (f: (i: TripItem) => TripItem) => setStops((s) => ({ ...s, items: s.items.map(f) }))
  const use = on && !!apiKey
  const cities = use ? trip.stops.filter((s, i) => !s.g && !isEnd(trip.stops, i)) : []
  const places = use ? trip.stops.flatMap((s) => s.items.filter((i) => !i.g && onGoogle(i)).map((i) => ({ s, i }))) : []
  const wanted = (i: TripItem) => i.photoOf ?? i.name
  const key = [...cities.map((s) => s.id + s.city), ...places.map(({ i }) => i.id + wanted(i))].join()
  useEffect(() => {
    const once = (k: string, f: () => Promise<void>) => {
      if (asked.current.has(k)) return
      asked.current.add(k)
      f().catch(() => {
        /* offline or out of quota: tried again next time the trip is opened */
      })
    }
    for (const s of cities)
      once(s.id + s.city, async () => {
        const where = [s.city, countryOf(s)].filter(Boolean).join(', ')
        let g = await findPhotos(apiKey, where, s.loc, 10)
        // Small towns often have no photos of their own; a sight there does.
        if (!g.names.length) g = await findPhotos(apiKey, `sights in ${where}`, s.loc, 10)
        setStops((x) => (x.id === s.id && x.city === s.city && !x.g ? { ...x, g } : x))
      })
    for (const { s, i } of places)
      once(i.id + wanted(i), async () => {
        const g = await findPhotos(apiKey, `${wanted(i)}, ${s.city}`, s.loc)
        setItems((x) => (x.id === i.id && wanted(x) === wanted(i) && !x.g ? { ...x, g } : x))
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, apiKey])
  /** New photo references for a Google place, once per visit. */
  return (placeId: string) => {
    if (!placeId || asked.current.has('r' + placeId)) return
    asked.current.add('r' + placeId)
    refreshPhotos(apiKey, placeId)
      .then((names) => {
        if (!names.length) return
        setStops((s) => (s.g?.id === placeId ? { ...s, g: { id: placeId, names } } : s))
        setItems((i) => (i.g?.id === placeId ? { ...i, g: { id: placeId, names } } : i))
      })
      .catch(() => {})
  }
}

function StopPage({
  stop,
  cityNotes,
  apiKey,
  showPhotos,
  onBack,
  onEdit,
  onStale,
  setItems,
}: {
  stop: Stop
  cityNotes: CityNotes
  apiKey: string
  showPhotos: boolean
  onBack: () => void
  onEdit: () => void
  onStale: (placeId: string) => void
  setItems: (f: (items: TripItem[]) => TripItem[]) => void
}) {
  const ctx = useContext(NotesContext)
  const [editing, setEditing] = useState<{ item: TripItem; isNew: boolean } | null>(null)
  const items = sortItems(stop.items)

  return (
    <div className="trip-stop">
      <button className="link back" onClick={onBack}>
        ‹ Route
      </button>
      <div className="trip-head">
        <div>
          <h2 className="city-title">{stop.city}</h2>
          <small>{[dateRange(stop.from, stop.to), nights(stop.from, stop.to) ? plural(nights(stop.from, stop.to), 'night') : ''].filter(Boolean).join(' · ')}</small>
        </div>
        <button className="btn small" onClick={onEdit}>
          Edit
        </button>
      </div>
      <section className="trip-section">
        <h3>Takeaways</h3>
        <Takeaways note={cityNotes[stop.city]} onEdit={() => ctx?.openCity(stop.city)} />
      </section>
      {KINDS.map((kind) => {
        const list = items.filter((i) => i.kind === kind)
        return (
          <section key={kind} className="trip-section">
            <h3>{KIND[kind].head}</h3>
            {list.map((i) => (
              <ItemRow
                key={i.id}
                item={i}
                stop={stop}
                apiKey={apiKey}
                showPhotos={showPhotos}
                onEdit={() => setEditing({ item: i, isNew: false })}
                onStale={onStale}
              />
            ))}
            <button className="link trip-add" onClick={() => setEditing({ item: { id: newId(), kind, name: '', date: stop.from, ...(kind === 'stay' ? { to: stop.to } : {}) }, isNew: true })}>
              + {KIND[kind].add}
            </button>
          </section>
        )
      })}
      {editing && (
        <ItemSheet
          key={editing.item.id}
          item={editing.item}
          stop={stop}
          onSave={(i) => setItems((all) => (all.some((x) => x.id === i.id) ? all.map((x) => (x.id === i.id ? i : x)) : [...all, i]))}
          onDelete={editing.isNew ? undefined : () => setItems((all) => all.filter((x) => x.id !== editing.item.id))}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  )
}

const stopPhotos = (stops: Stop[]) => stops.flatMap((s) => s.items.flatMap((i) => i.photos ?? []))

// ---- Trip page ---------------------------------------------------------

/** Without `onEdit` it is only for reading. */
export function LegRow({ prev, stop, onEdit }: { prev: Stop; stop: Stop; onEdit?: () => void }) {
  const l = stop.leg
  const ends = [l?.from, l?.to].filter(Boolean).join(' → ')
  const times = [timeLabel(l?.dep), timeLabel(l?.arr)].filter(Boolean).join(' – ')
  return (
    <button disabled={!onEdit} className={`trip-leg ${l?.mode ?? 'none'}`} onClick={onEdit} aria-label={`${prev.city} to ${stop.city}`}>
      <span className="trip-rail">
        <span className="trip-mode">
          <LegIcon mode={l?.mode} size={15} />
        </span>
      </span>
      {l ? (
        <span className="trip-leg-text">
          <b>{[l.mode && MODE_LABEL[l.mode], duration(l.mins)].filter(Boolean).join(' · ') || 'Travel'}</b>
          <small>{[l.name, ends, times].filter(Boolean).join(' · ')}</small>
          {l.note && <small>{l.note}</small>}
        </span>
      ) : (
        <span className="trip-leg-text">
          {onEdit && <span className="link inline">+ How did you get there?</span>}
        </span>
      )}
    </button>
  )
}

/** A city on the route. The name opens it; the arrow folds its list away. */
export function StopRow({ stop, n, folded, onFold, onOpen }: { stop: Stop; n?: number; folded: boolean; onFold: () => void; onOpen: () => void }) {
  const items = sortItems(stop.items)
  const groups = KINDS.map((k) => ({ k, list: items.filter((i) => i.kind === k) })).filter((g) => g.list.length)
  return (
    <div className={`trip-stop-row ${n ? '' : 'end'}`}>
      <span className="trip-rail">
        <span className="trip-num">{n ?? ''}</span>
      </span>
      <div className="trip-stop-main">
        <button className="trip-stop-open" onClick={onOpen}>
          <span className="trip-stop-head">
            <b>{stop.city}</b>
            <small>{[dateRange(stop.from, stop.to), nights(stop.from, stop.to) ? plural(nights(stop.from, stop.to), 'night') : ''].filter(Boolean).join(' · ')}</small>
          </span>
          {folded && groups.length > 0 && (
            <span className="trip-counts">
              {groups.map(({ k, list }) => (
                <span key={k} aria-label={plural(list.length, KIND[k].one)}>
                  <Icon name={KIND[k].icon} size={15} /> {list.length}
                </span>
              ))}
            </span>
          )}
          {!folded &&
            groups.map(({ k, list }) => (
              <span key={k} className="trip-line">
                <Icon name={KIND[k].icon} size={15} />
                <span className="trip-names">
                  {list.map((i) => (
                    <span key={i.id} className={`trip-name ${i.tag ?? ''} ${i.example ? 'example' : ''}`}>
                      {i.tag && <i className={`trip-dot ${i.tag}`} role="img" aria-label={TAG_LABEL[i.tag]} />}
                      {i.name}
                    </span>
                  ))}
                </span>
              </span>
            ))}
        </button>
      </div>
      {groups.length > 0 && (
        <button className={`trip-fold ${folded ? '' : 'open'}`} onClick={onFold} aria-expanded={!folded} aria-label={`${folded ? 'Show' : 'Hide'} what's in ${stop.city}`}>
          <span className="chev">›</span>
        </button>
      )}
    </div>
  )
}

function TripPage({
  trip,
  setTrip,
  onDelete,
  onBack,
  cityNotes,
  apiKey,
  showPhotos,
}: {
  trip: Trip
  setTrip: (f: (t: Trip) => Trip) => void
  onDelete: () => void
  onBack: () => void
  cityNotes: CityNotes
  apiKey: string
  showPhotos: boolean
}) {
  const [stopId, setStopId] = useState<string | null>(null)
  const [sheet, setSheet] = useState<{ kind: 'title' } | { kind: 'country'; name: string } | { kind: 'stop' | 'leg'; id?: string } | null>(null)
  const [sharing, setSharing] = useState(false)
  const refresh = usePhotoLookup(trip, setTrip, apiKey, showPhotos)
  const [view, setView] = useStored<'summary' | 'journal'>('tripView', 'summary')
  // Cities folded shut on the route, remembered on this device.
  const [folded, setFolded] = useStored<string[]>('tripFolded', [])
  const top = useRef<HTMLDivElement>(null)
  // Each page starts at its top, whatever the last one was scrolled to.
  useEffect(() => {
    top.current?.closest('main')?.scrollTo(0, 0)
  }, [stopId])
  const uid = useContext(NotesContext)?.uid
  const { stops } = trip
  const setStop = (id: string, f: (s: Stop) => Stop) => setTrip((t) => ({ ...t, stops: sortStops(t.stops.map((s) => (s.id === id ? f(s) : s))) }))
  const open = stops.find((s) => s.id === stopId)
  const f = tripFacts(trip)
  const at = (sheet?.kind === 'stop' || sheet?.kind === 'leg') && sheet.id ? stops.findIndex((s) => s.id === sheet.id) : -1
  const foldable = stops.filter((s) => s.items.length).map((s) => s.id)
  const allFolded = foldable.every((id) => folded.includes(id))
  const countries = countriesOf(trip)
  const know = countries.length > 0 && (
    <section className="trip-section trip-know">
      <h3>Takeaways</h3>
      {countries.map((c) => (
        <Takeaways key={c} name={c} note={trip.countries?.[c]} onEdit={() => setSheet({ kind: 'country', name: c })} />
      ))}
    </section>
  )
  let n = 0
  return (
    <div className="trip" ref={top}>
      {open ? (
        <StopPage
          key={open.id}
          stop={open}
          cityNotes={cityNotes}
          apiKey={apiKey}
          showPhotos={showPhotos}
          onBack={() => setStopId(null)}
          onEdit={() => setSheet({ kind: 'stop', id: open.id })}
          onStale={refresh}
          setItems={(g) => setStop(open.id, (s) => ({ ...s, items: g(s.items) }))}
        />
      ) : (
        <>
          <button className="link back" onClick={onBack}>
            ‹ All trips
          </button>
          <div className="trip-head">
            <div>
              <h2 className="city-title">{trip.title}</h2>
              <small>
                {stops.length
                  ? [dateRange(f.from, f.to), plural(f.cities, 'city', 'cities'), plural(f.nights, 'night'), f.flights ? plural(f.flights, 'flight') : ''].filter(Boolean).join(' · ')
                  : 'No cities yet'}
              </small>
            </div>
            <div className="row">
              {f.cities > 0 && (
                <button className="btn small trip-share" onClick={() => setSharing(true)}>
                  <Icon name="share" size={14} /> Share
                </button>
              )}
              <button className="btn small" onClick={() => setSheet({ kind: 'title' })}>
                Edit
              </button>
            </div>
          </div>
          {stops.length > 0 && (
            <div className="segmented" role="tablist">
              <button className={view === 'summary' ? 'on' : ''} onClick={() => setView('summary')}>
                Summary
              </button>
              <button className={view === 'journal' ? 'on' : ''} onClick={() => setView('journal')}>
                Journal
              </button>
            </div>
          )}
          {view === 'journal' && stops.length > 0 ? (
            <>
              <Journal trip={trip} cityNotes={cityNotes} apiKey={apiKey} showPhotos={showPhotos} onOpenStop={setStopId} onStale={refresh} />
              {know}
            </>
          ) : (
            <>
          <RouteMap stops={stops} onStop={setStopId} onLeg={(id) => setSheet({ kind: 'leg', id })} />
              {know}
          {foldable.length > 1 && (
            <button
              className="link inline trip-fold-all"
              onClick={() => setFolded((all) => (allFolded ? all.filter((id) => !foldable.includes(id)) : [...new Set([...all, ...foldable])]))}
            >
              {allFolded ? 'Expand all' : 'Collapse all'}
            </button>
          )}
          <div className="trip-route">
            {stops.map((s, i) => {
              const end = isEnd(stops, i)
              if (!end) n++
              return (
                <div key={s.id}>
                  {i > 0 && <LegRow prev={stops[i - 1]} stop={s} onEdit={() => setSheet({ kind: 'leg', id: s.id })} />}
                  <StopRow stop={s} n={end ? undefined : n} folded={folded.includes(s.id)} onFold={() => setFolded((all) => (all.includes(s.id) ? all.filter((x) => x !== s.id) : [...all, s.id]))} onOpen={() => setStopId(s.id)} />
                </div>
              )
            })}
          </div>
          <button className="link trip-add" onClick={() => setSheet({ kind: 'stop' })}>
            + Add a city
          </button>
            </>
          )}
        </>
      )}
      {sharing && <ShareTripSheet trip={trip} cityNotes={cityNotes} apiKey={apiKey} onClose={() => setSharing(false)} />}
      {sheet?.kind === 'country' && (
        <CityNoteSheet
          country
          city={sheet.name}
          note={trip.countries?.[sheet.name]}
          onSave={(name, note) =>
            setTrip((t) => {
              const { [name]: _old, ...rest } = t.countries ?? {}
              return { ...t, countries: note ? { ...rest, [name]: note } : rest }
            })
          }
          onClose={() => setSheet(null)}
        />
      )}
      {sheet?.kind === 'title' && <TitleSheet trip={trip} onSave={(title) => setTrip((t) => ({ ...t, title }))} onDelete={onDelete} onClose={() => setSheet(null)} />}
      {sheet?.kind === 'stop' && (
        <StopSheet
          stop={stops[at]}
          apiKey={apiKey}
          onSave={(s) => (stops[at] ? setStop(s.id, () => s) : setTrip((t) => ({ ...t, stops: sortStops([...t.stops, s]) })))}
          onDelete={
            stops[at] &&
            (() => {
              setStopId(null)
              dropPhotos(stopPhotos([stops[at]]), uid)
              setTrip((t) => ({ ...t, stops: t.stops.filter((s) => s.id !== stops[at].id) }))
            })
          }
          onClose={() => setSheet(null)}
        />
      )}
      {sheet?.kind === 'leg' && at > 0 && <LegSheet prev={stops[at - 1]} stop={stops[at]} onSave={(leg) => setStop(stops[at].id, (s) => ({ ...s, leg }))} onClose={() => setSheet(null)} />}
    </div>
  )
}

// ---- Trips list --------------------------------------------------------

/** Paste a trip link; also how a trip link opened elsewhere gets into the home-screen app. */
function PasteSheet({ onAdd, onClose }: { onAdd: (t: TripLink) => void; onClose: () => void }) {
  const [text, setText] = useState('')
  const [bad, setBad] = useState(false)
  return (
    <Sheet title="Add from a link" hint="Paste a trip link you were sent." onClose={onClose}>
      <textarea className="input" rows={3} autoFocus aria-label="Trip link" value={text} onChange={(e) => (setText(e.target.value), setBad(false))} />
      {bad && <p className="error">That isn't a complete trip link. Copy the whole link and try again.</p>}
      <div className="row">
        <button
          className="btn primary"
          disabled={!text.trim()}
          onClick={() =>
            decodeTrip(text)
              .then((t) => {
                onClose()
                onAdd(t)
              })
              .catch(() => setBad(true))
          }
        >
          Next
        </button>
      </div>
    </Sheet>
  )
}

/** Saved > Trips. */
export function TripsView({
  trips,
  setTrips,
  onLink,
  cityNotes,
  apiKey,
  showPhotos,
}: {
  trips: Trips
  setTrips: (f: (t: Trips) => Trips) => void
  /** A trip link was pasted */
  onLink: (t: TripLink) => void
  cityNotes: CityNotes
  apiKey: string
  showPhotos: boolean
}) {
  const uid = useContext(NotesContext)?.uid
  const [openId, setOpenId] = useStored<string | null>('tripOpen', null)
  const [sheet, setSheet] = useState<'new' | 'paste' | null>(null)
  const trip = openId ? trips[openId] : undefined
  if (trip)
    return (
      <TripPage
        key={trip.id}
        trip={trip}
        setTrip={(f) => setTrips((all) => (all[trip.id] ? { ...all, [trip.id]: f(all[trip.id]) } : all))}
        onDelete={() => {
          setOpenId(null)
          dropPhotos(stopPhotos(trip.stops), uid)
          setTrips((all) => {
            const { [trip.id]: _gone, ...rest } = all
            return rest
          })
        }}
        onBack={() => setOpenId(null)}
        cityNotes={cityNotes}
        apiKey={apiKey}
        showPhotos={showPhotos}
      />
    )
  const list = Object.values(trips).sort((a, b) => (b.stops[0]?.from ?? '9').localeCompare(a.stops[0]?.from ?? '9'))
  return (
    <div className="trips">
      {list.length === 0 && <p className="hint">Keep the trips you took: the route, where you stayed, what you ate, and what to skip next time.</p>}
      {list.map((t) => {
        const f = tripFacts(t)
        return (
          <button key={t.id} className="trip-card" onClick={() => setOpenId(t.id)}>
            <RouteMap stops={t.stops} small />
            <span>
              <b>{t.title}</b>
              <small>{t.stops.length ? [dateRange(f.from, f.to), plural(f.cities, 'city', 'cities'), plural(f.nights, 'night')].join(' · ') : 'No cities yet'}</small>
            </span>
          </button>
        )
      })}
      <div className="trips-add">
        <button className="link trip-add" onClick={() => setSheet('new')}>
          + New trip
        </button>
        <button className="link trip-add" onClick={() => setSheet('paste')}>
          Add from a link
        </button>
      </div>
      {sheet === 'new' && (
        <TitleSheet
          onSave={(title) => {
            const id = newId()
            setTrips((all) => ({ ...all, [id]: { id, title, stops: [] } }))
            setOpenId(id)
          }}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'paste' && (
        <PasteSheet onAdd={onLink} onClose={() => setSheet(null)} />
      )}
    </div>
  )
}

/** Asks before adding the trip in a link that was just opened. */
export function AddTripSheet({ link, trips, cityNotes, onAdd, onClose }: { link: TripLink; trips: Trips; cityNotes: CityNotes; onAdd: () => void; onClose: () => void }) {
  const { trip, notes } = link
  const have = trips[trip.id]
  const { cities, places } = mergeTrip(trips, link, today())
  const fresh = { ...newNotes(have?.countries, trip.countries ?? {}), ...newNotes(cityNotes, notes) }
  const names = Object.keys(fresh)
  const gains = [cities && plural(cities, 'new city', 'new cities'), (places.length || names.length) && 'the notes below'].filter(Boolean).join(' and ')
  return (
    <Sheet
      title={trip.title}
      hint={have ? (gains ? `Adds ${gains} to this trip. What you wrote stays as it is.` : 'You already have everything in this link.') : trip.stops.map((s) => s.city).join(', ')}
      onClose={onClose}
    >
      {have &&
        places.map((i) => (
          <div key={i.id} className="know">
            <b className="know-name">
              {i.name} <TagBadge tag={i.tag} />
            </b>
            {i.note && <span className="note-text">{i.note}</span>}
            {i.url && <span className="hint">{shortHost(i.url)} link</span>}
          </div>
        ))}
      {names.map((name) => (
        <Takeaways key={name} name={name} note={fresh[name]} />
      ))}
      <div className="row">
        <button className="btn primary" onClick={onAdd}>
          {!have ? 'Add to my trips' : gains ? 'Add' : 'Open it'}
        </button>
      </div>
    </Sheet>
  )
}
