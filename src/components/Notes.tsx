import { useContext, useState } from 'react'
import { CITIES, cityOf } from '../areas'
import {
  CITY_FIELDS,
  NotesContext,
  hasCityNote,
  hasNote,
  makeNote,
  monthLabel,
  noteCity,
  placeFromNote,
  today,
  manualPlace,
  mapsSearchUrl,
  shortHost,
  VERDICT_LABEL,
  visitedCities,
  type CityNote,
  type CityNotes,
  type PlaceNote,
  type PlaceNotes,
  type Verdict,
} from '../notes'
import type { Place } from '../types'
import { Directions } from './Directions'
import { Icon } from './Icon'
import { Sheet } from './Plan'
import { NotePhotos, PhotoPicker, dropPhotos } from './NotePhotos'

/** Note text with web links made tappable. */
export function NoteText({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/[^\s]+)/g)
  return (
    <>
      {parts.map((s, i) =>
        i % 2 ? (
          <a key={i} href={s} target="_blank" rel="noreferrer">
            {s.replace(/^https?:\/\/(www\.)?/, '').slice(0, 40)}
            {s.length > 48 ? '…' : ''}
          </a>
        ) : (
          s
        ),
      )}
    </>
  )
}

export function VerdictBadge({ v }: { v?: Verdict }) {
  if (!v) return null
  return <span className={`verdict ${v}`}>{VERDICT_LABEL[v]}</span>
}

/** A place's note as shown on a card: verdict and text. */
export function NoteBox({ note, onClick }: { note?: PlaceNote; onClick?: () => void }) {
  if (!note?.text && !note?.verdict && !note?.photos?.length) return null
  return (
    <div className={`note ${onClick ? 'tappable' : ''}`} onClick={onClick}>
      <NotePhotos ids={note.photos} />
      <VerdictBadge v={note!.verdict} />
      {note!.text && (
        <span className="note-text">
          <NoteText text={note!.text} />
        </span>
      )}
    </div>
  )
}

/** Note button on a place card; filled in when the place has a note. */
export function NoteButton({ place, className = 'fav', withLabel }: { place: Place; className?: string; withLabel?: boolean }) {
  const ctx = useContext(NotesContext)
  if (!ctx) return null
  const on = hasNote(ctx.notes[place.id])
  return (
    <button
      className={`${className} note-btn ${on ? 'on' : ''}`}
      onClick={() => ctx.openNote(place)}
      aria-label={on ? `Your note on ${place.name}` : `Add a note on ${place.name}`}
      title="Note"
    >
      <Icon name="note" size={16} />
      {withLabel && (on ? 'Note' : 'Add note')}
    </button>
  )
}

/** Write or change the note on one place. */
export function NoteSheet({
  place,
  note,
  city,
  kind,
  onSave,
  onClose,
}: {
  place: Place
  note?: PlaceNote
  /** City page it was opened from */
  city?: string
  kind?: 'stay'
  onSave: (id: string, n: PlaceNote | undefined) => void
  onClose: () => void
}) {
  const [text, setText] = useState(note?.text ?? '')
  const [verdict, setVerdict] = useState<Verdict | undefined>(note?.verdict)
  const stay = (kind ?? note?.kind) === 'stay'
  const [url, setUrl] = useState(note?.url ?? '')
  const uid = useContext(NotesContext)?.uid
  const [photos, setPhotos] = useState<string[]>(note?.photos ?? [])
  const before = note?.photos ?? []
  // Closing without saving drops photos added in this sheet; saving drops the ones removed.
  const close = () => {
    dropPhotos(photos.filter((id) => !before.includes(id)), uid)
    onClose()
  }
  const save = () => {
    onSave(place.id, makeNote(place, text, stay ? undefined : verdict, city ?? note?.city, kind ?? note?.kind, stay ? url : undefined, photos))
    dropPhotos(before.filter((id) => !photos.includes(id)), uid)
    onClose()
  }
  return (
    <Sheet
      title={place.name}
      hint={note?.at ? `Your note · last changed ${monthLabel(note.at)}` : 'Only you see this, unless you share with notes on.'}
      onClose={close}
    >
      {/* Stays are only ones worth going back to, so they get no verdict. */}
      {!stay && (
        <div className="chips">
          {(['again', 'skip'] as const).map((v) => (
            <button key={v} className={`chip verdict-chip ${v} ${verdict === v ? 'on' : ''}`} onClick={() => setVerdict(verdict === v ? undefined : v)}>
              {VERDICT_LABEL[v]}
            </button>
          ))}
        </div>
      )}
      <textarea
        className="input"
        rows={5}
        autoFocus={!note}
        placeholder={
          stay
            ? 'e.g. 3 min to Namba station, small rooms, great breakfast, ask for a high floor'
            : place.category === 'shopping'
            ? 'e.g. tax-free over ¥5,000, sizes run small'
            : 'e.g. get the tsukemen, cash only, queue was 40 min at noon'
        }
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <PhotoPicker ids={photos} onChange={setPhotos} />
      {stay && (
        <label className="label city-field">
          Link
          <input
            className="input"
            type="url"
            inputMode="url"
            placeholder="Booking, Airbnb or hotel page"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
        </label>
      )}
      <div className="row">
        {hasNote(note) && (
          <button
            className="btn"
            onClick={() => {
              onSave(place.id, undefined)
              dropPhotos([...new Set([...before, ...photos])], uid)
              onClose()
            }}
          >
            Delete note
          </button>
        )}
        <button className="btn primary" onClick={save}>
          Save note
        </button>
      </div>
    </Sheet>
  )
}

const COUNTRY_HINT = {
  do: 'e.g. trains are fast and on time',
  dont: 'e.g. foreign cards often refused',
  tips: 'e.g. apps to install first: Amap for maps, Meituan for food, Alipay to pay',
}

/** Pros, cons and tips for a city or a country; tap to change them. */
export function Takeaways({ name, note, onEdit }: { name?: string; note?: CityNote; onEdit: () => void }) {
  return (
    <button className={`know ${hasCityNote(note) ? '' : 'empty'}`} onClick={onEdit} aria-label={name ? `${name} takeaways` : 'Takeaways'}>
      {name && <b className="know-name">{name}</b>}
      {hasCityNote(note) ? (
        CITY_FIELDS.filter((f) => note![f.key]).map((f) => (
          <span key={f.key} className={`know-line ${f.key}`}>
            <b>{f.label}</b>
            <span className="note-text">{note![f.key]}</span>
          </span>
        ))
      ) : (
        <span className="know-add">+ Add pros, cons and tips</span>
      )}
    </button>
  )
}

/** Write or change what you learned about a city. */
export function CityNoteSheet({
  city,
  note,
  country,
  onSave,
  onClose,
}: {
  city: string
  note?: CityNote
  /** Notes on a whole country: no cover photo */
  country?: boolean
  onSave: (city: string, n: CityNote | undefined) => void
  onClose: () => void
}) {
  const [draft, setDraft] = useState<CityNote>(note ?? {})
  const uid = useContext(NotesContext)?.uid
  const cover = draft.cover ? [draft.cover] : []
  const close = () => {
    if (draft.cover && draft.cover !== note?.cover) dropPhotos([draft.cover], uid)
    onClose()
  }
  return (
    <Sheet title={`${city} takeaways`} hint="For next time. Only you see this." onClose={close}>
      {!country && <PhotoPicker ids={cover} max={1} label="Cover photo" onChange={(ids) => setDraft((d) => ({ ...d, cover: ids[0] }))} />}
      {CITY_FIELDS.map((f) => (
        <label key={f.key} className="label city-field">
          {f.label}
          <textarea
            className="input"
            rows={3}
            placeholder={country ? COUNTRY_HINT[f.key] : f.placeholder}
            value={draft[f.key] ?? ''}
            onChange={(e) => setDraft((d) => ({ ...d, [f.key]: e.target.value }))}
          />
        </label>
      ))}
      <div className="row">
        <button
          className="btn primary"
          onClick={() => {
            const n: CityNote = { at: today() }
            for (const f of CITY_FIELDS) {
              const v = draft[f.key]?.trim()
              if (v) n[f.key] = v
            }
            if (draft.cover) n.cover = draft.cover
            if (note?.cover && note.cover !== draft.cover) dropPhotos([note.cover], uid)
            onSave(city, hasCityNote(n) ? n : undefined)
            onClose()
          }}
        >
          Save
        </button>
      </div>
    </Sheet>
  )
}

/** A city's notes, read-only, tap to edit. */
export function CityNoteCard({ city, note, onEdit }: { city: string; note?: CityNote; onEdit: () => void }) {
  if (!hasCityNote(note))
    return (
      <button className="city-note empty" onClick={onEdit}>
        <Icon name="note" size={15} /> Add {city} takeaways: pros, cons and tips
      </button>
    )
  return (
    <div className="city-note" onClick={onEdit} role="button" tabIndex={0}>
      <div className="city-note-head">
        <b>{city} takeaways</b>
        <small>{monthLabel(note!.at)}</small>
        <span className="link">Edit</span>
      </div>
      {CITY_FIELDS.filter((f) => note![f.key]).map((f) => (
        <div key={f.key} className={`city-line ${f.key}`}>
          <span className="city-line-label">{f.label}</span>
          <span className="note-text">
            <NoteText text={note![f.key]!} />
          </span>
        </div>
      ))}
    </div>
  )
}

/** One place on a city page, guidebook style: thumbnail, dot, name, note, links. */
function NoteRow({ id, n, saved, city, onShowOnMap }: { id: string; n: PlaceNote; saved?: Place; city: string; onShowOnMap: (p: Place) => void }) {
  const ctx = useContext(NotesContext)
  const p = saved ?? placeFromNote(id, n)
  const open = () => ctx?.openNote(p, city, n.kind)
  const dot = n.kind === 'stay' ? 'stay' : (n.verdict ?? 'none')
  return (
    <div className="gb-row">
      {n.photos?.[0] && <NotePhotos ids={[n.photos[0]]} />}
      <div className="gb-main">
        <button className="gb-name" onClick={open}>
          <span className={`gb-dot ${dot}`} />
          <b>{n.name}</b>
          {(n.photos?.length ?? 0) > 1 && <small>{n.photos!.length} photos</small>}
        </button>
        {n.text && (
          <span className="gb-text note-text" onClick={open}>
            <NoteText text={n.text} />
          </span>
        )}
        <span className="gb-links">
          {n.url && (
            <a href={n.url} target="_blank" rel="noreferrer">
              {shortHost(n.url)} ↗
            </a>
          )}
          {n.location ? (
            <Directions place={p} className="link" />
          ) : (
            <a href={mapsSearchUrl(n.name, city)} target="_blank" rel="noreferrer">
              Maps ↗
            </a>
          )}
          {saved && (
            <button className="link" onClick={() => onShowOnMap(saved)}>
              Map
            </button>
          )}
        </span>
      </div>
    </div>
  )
}

/** Pick a saved place to write about, or type in the name of one. */
function AddPlaceSheet({
  city,
  saved,
  notes,
  onClose,
}: {
  city: string
  saved: Place[]
  notes: PlaceNotes
  onClose: () => void
}) {
  const ctx = useContext(NotesContext)
  const [name, setName] = useState('')
  const [showAll, setShowAll] = useState(false)
  const unnoted = saved.filter((p) => !hasNote(notes[p.id]))
  const here = unnoted.filter((p) => cityOf(p.location) === city)
  const list = showAll || here.length === 0 ? unnoted : here
  const pick = (p: Place) => {
    onClose()
    ctx?.openNote(p, city)
  }
  return (
    <Sheet title={`Add a place in ${city}`} onClose={onClose}>
      <label className="label">Type its name</label>
      <div className="add-name">
        <input
          className="input"
          placeholder="e.g. Ramen Nagi Golden Gai"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && name.trim() && pick(manualPlace(name))}
        />
        <button className="btn primary" disabled={!name.trim()} onClick={() => pick(manualPlace(name))}>
          Next
        </button>
      </div>
      {list.length > 0 && (
        <>
          <label className="label">Or pick one you saved{list === here ? ` in ${city}` : ''}</label>
          {list.map((p) => (
            <button key={p.id} className="plan-item pick" onClick={() => pick(p)}>
              <b>{p.name}</b>
              <small>{[p.typeLabel, p.rating?.toFixed(1), list === here ? '' : cityOf(p.location)].filter(Boolean).join(' · ')}</small>
            </button>
          ))}
          {!showAll && list === here && here.length < unnoted.length && (
            <button className="link" onClick={() => setShowAll(true)}>
              Show saved places from every city
            </button>
          )}
        </>
      )}
    </Sheet>
  )
}

/** Saved > Cities: the cities you've been to. Tap one for its notes and standout places. */
export function CitiesView({
  notes,
  cityNotes,
  saved,
  onAddCity,
  onRemoveCity,
  onShowOnMap,
}: {
  notes: PlaceNotes
  cityNotes: CityNotes
  saved: Place[]
  onAddCity: (city: string) => void
  onRemoveCity: (city: string) => void
  onShowOnMap: (p: Place) => void
}) {
  const ctx = useContext(NotesContext)
  const [city, setCity] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [newCity, setNewCity] = useState('')
  const [addPlace, setAddPlace] = useState(false)
  const [stayName, setStayName] = useState<string | null>(null)
  const byId = new Map(saved.map((p) => [p.id, p]))
  const cities = visitedCities(cityNotes, notes)
  const entries = Object.entries(notes).filter(([, n]) => hasNote(n))
  const inCity = (c: string) => entries.filter(([, n]) => noteCity(n) === c)
  const order: Record<string, number> = { again: 0, undefined: 1, skip: 2 }

  if (city) {
    const sorted = inCity(city).sort(
      (a, b) => order[String(a[1].verdict)] - order[String(b[1].verdict)] || (b[1].at ?? '').localeCompare(a[1].at ?? ''),
    )
    const here = sorted.filter(([, n]) => n.kind !== 'stay')
    const stays = sorted.filter(([, n]) => n.kind === 'stay')
    const addStay = () => {
      if (!stayName?.trim()) return
      ctx?.openNote(manualPlace(stayName), city, 'stay')
      setStayName(null)
    }
    const groups: { key: string; label: string; items: typeof sorted }[] = [
      { key: 'again', label: 'Go again', items: here.filter(([, n]) => n.verdict === 'again') },
      { key: 'none', label: 'Noted', items: here.filter(([, n]) => !n.verdict) },
      { key: 'skip', label: 'Skip next time', items: here.filter(([, n]) => n.verdict === 'skip') },
    ]
    const cn = cityNotes[city]
    return (
      <div className="notes-view gb">
        <button className="link back" onClick={() => setCity(null)}>
          ‹ All cities
        </button>
        <h2 className="city-title">{city}</h2>
        {groups
          .filter((g) => g.items.length)
          .map((g) => (
            <section key={g.key} className="gb-section">
              <h3 className={`gb-head ${g.key}`}>{g.label}</h3>
              {g.items.map(([id, n]) => (
                <NoteRow key={id} id={id} n={n} saved={byId.get(id)} city={city} onShowOnMap={onShowOnMap} />
              ))}
            </section>
          ))}
        {here.length === 0 && <p className="hint">Add the restaurants and spots that stood out, with a note on each.</p>}
        <button className="link gb-add" onClick={() => setAddPlace(true)}>
          + Add a place
        </button>
        {stays.length > 0 && (
          <section className="gb-section">
            <h3 className="gb-head stay">Stays</h3>
            {stays.map(([id, n]) => (
              <NoteRow key={id} id={id} n={n} saved={byId.get(id)} city={city} onShowOnMap={onShowOnMap} />
            ))}
          </section>
        )}
        {stayName === null ? (
          <button className="link gb-add" onClick={() => setStayName('')}>
            + {stays.length ? 'Add another stay' : 'Add a stay: a hotel or BnB that stood out'}
          </button>
        ) : (
          <div className="add-name">
            <input
              className="input"
              autoFocus
              placeholder="Hotel or BnB name"
              value={stayName}
              onChange={(e) => setStayName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addStay()}
            />
            <button className="btn primary" disabled={!stayName.trim()} onClick={addStay}>
              Next
            </button>
          </div>
        )}
        <section className="gb-section">
          <h3 className="gb-head tips">Takeaways</h3>
          {hasCityNote(cn) ? (
            <button className="gb-tips" onClick={() => ctx?.openCity(city)}>
              {cn!.do && (
                <span className="gb-tip do">
                  <i>✓</i>
                  <span className="note-text">{cn!.do}</span>
                </span>
              )}
              {cn!.dont && (
                <span className="gb-tip dont">
                  <i>✕</i>
                  <span className="note-text">{cn!.dont}</span>
                </span>
              )}
              {cn!.tips && (
                <span className="gb-tip">
                  <i>·</i>
                  <span className="note-text">{cn!.tips}</span>
                </span>
              )}
              <small className="link">Edit</small>
            </button>
          ) : (
            <button className="link gb-add" onClick={() => ctx?.openCity(city)}>
              + Add pros, cons and tips for {city}
            </button>
          )}
        </section>
        {sorted.length === 0 && !hasCityNote(cn) && (
          <button
            className="link gb-remove"
            onClick={() => {
              onRemoveCity(city)
              setCity(null)
            }}
          >
            Remove {city} from your cities
          </button>
        )}
        {addPlace && <AddPlaceSheet city={city} saved={saved} notes={notes} onClose={() => setAddPlace(false)} />}
      </div>
    )
  }

  const suggestions = (CITIES as readonly string[]).filter((c) => !cities.includes(c))
  const add = (c: string) => {
    const name = c.trim()
    if (!name) return
    onAddCity(name)
    setAdding(false)
    setNewCity('')
    setCity(name)
  }
  return (
    <div className="notes-view gb">
      {cities.map((c) => {
        const all = inCity(c)
        const here = all.filter(([, n]) => n.kind !== 'stay')
        const stayCount = all.length - here.length
        const again = here.filter(([, n]) => n.verdict === 'again').length
        const cn = cityNotes[c]
        const preview = cn?.do ? `Do: ${cn.do}` : cn?.tips ? `Tip: ${cn.tips}` : cn?.dont ? `Don't: ${cn.dont}` : ''
        return (
          <button key={c} className="city-row gb-city" onClick={() => setCity(c)}>
            {cn?.cover && <NotePhotos ids={[cn.cover]} size="cover" />}
            <span className="city-row-main">
              <b>{c}</b>
              <small>
                {[
                  here.length ? `${here.length} ${here.length === 1 ? 'place' : 'places'}` : stayCount ? '' : 'No places yet',
                  again ? `${again} to go again` : '',
                  stayCount ? `${stayCount} ${stayCount === 1 ? 'stay' : 'stays'}` : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </small>
              {preview && <span className="city-row-preview">{preview}</span>}
            </span>
            <span className="chev">›</span>
          </button>
        )
      })}
      {cities.length === 0 && (
        <p className="hint">Add the cities you've been to. In each one you can keep its pros, cons and tips, and the places that stood out.</p>
      )}
      {adding ? (
        <div className="add-city">
          <div className="add-name">
            <input
              className="input"
              autoFocus
              placeholder="City name, e.g. Kyoto"
              value={newCity}
              onChange={(e) => setNewCity(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && add(newCity)}
            />
            <button className="btn primary" disabled={!newCity.trim()} onClick={() => add(newCity)}>
              Add
            </button>
          </div>
          {suggestions.length > 0 && (
            <div className="chips">
              {suggestions.map((c) => (
                <button key={c} className="chip" onClick={() => add(c)}>
                  {c}
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <button className="link gb-add" onClick={() => setAdding(true)}>
          + Add a city
        </button>
      )}
    </div>
  )
}
