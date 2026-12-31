import { useContext, useState } from 'react'
import {
  CITY_FIELDS,
  NotesContext,
  hasCityNote,
  hasNote,
  makeNote,
  monthLabel,
  today,
  VERDICT_LABEL,
  type CityNote,
  type PlaceNote,
  type Verdict,
} from '../notes'
import type { Place } from '../types'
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

/** A takeaway field: one line per point, set apart when there are several. */
export const Lines = ({ text }: { text: string }) => (
  <span className="note-text note-lines">
    {text.split('\n').filter((l) => l.trim()).map((l, i) => (
      <span key={i}>{l}</span>
    ))}
  </span>
)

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
export function Takeaways({ name, note, onEdit }: { name?: string; note?: CityNote; onEdit?: () => void }) {
  return (
    <button disabled={!onEdit} className={`know ${hasCityNote(note) ? '' : 'empty'}`} onClick={onEdit} aria-label={name ? `${name} takeaways` : 'Takeaways'}>
      {name && <b className="know-name">{name}</b>}
      {hasCityNote(note) ? (
        CITY_FIELDS.filter((f) => note![f.key]).map((f) => (
          <span key={f.key} className={`know-line ${f.key}`}>
            <b>{f.label}</b>
            <Lines text={note![f.key]!} />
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
