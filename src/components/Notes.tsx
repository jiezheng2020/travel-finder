import { useContext, useState } from 'react'
import {
  TOPICS,
  TOPIC_HINT,
  byTopic,
  cleanPoint,
  NotesContext,
  hasCityNote,
  hasNote,
  makeNote,
  pointsOf,
  monthLabel,
  today,
  VERDICT_LABEL,
  type CityNote,
  type Point,
  type Topic,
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

const MARK = { good: ['✓', 'Good'], bad: ['✕', 'Avoid'] } as const

/** Takeaways under their topics. `links` makes web addresses tappable, where the text isn't inside a button. */
export const Points = ({ note, links }: { note?: CityNote; links?: boolean }) => (
  <>
    {byTopic(note).map(({ topic, points }) => (
      <span key={topic} className="know-line">
        <b>{topic}</b>
        <span className="know-points">
          {points.map((p, i) => (
            <span key={i} className="note-text">
              {p.mark ? (
                <i className={p.mark} role="img" aria-label={MARK[p.mark][1]}>
                  {MARK[p.mark][0]}
                </i>
              ) : (
                <i />
              )}
              {links ? <NoteText text={p.text} /> : p.text}
            </span>
          ))}
        </span>
      </span>
    ))}
  </>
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

/** Takeaways for a city or a country; tap to change them. */
export function Takeaways({ name, note, onEdit }: { name?: string; note?: CityNote; onEdit?: () => void }) {
  return (
    <button disabled={!onEdit} className={`know ${hasCityNote(note) ? '' : 'empty'}`} onClick={onEdit} aria-label={name ? `${name} takeaways` : 'Takeaways'}>
      {name && <b className="know-name">{name}</b>}
      {hasCityNote(note) ? (
        <Points note={note} />
      ) : (
        <span className="know-add">+ Add takeaways</span>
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
  const [cover1, setCover] = useState(note?.cover)
  // Each row keeps its own key, so removing one leaves the others as typed.
  const [rows, setRows] = useState(() => {
    const have = pointsOf(note)
    return (have.length ? have : [{ topic: 'Other', text: '' } as Point]).map((p, key) => ({ ...p, key }))
  })
  const change = (key: number, to: Partial<Point>) => setRows((all) => all.map((x) => (x.key === key ? { ...x, ...to } : x)))
  const uid = useContext(NotesContext)?.uid
  const cover = cover1 ? [cover1] : []
  const close = () => {
    if (cover1 && cover1 !== note?.cover) dropPhotos([cover1], uid)
    onClose()
  }
  return (
    <Sheet title={`${city} takeaways`} hint="For next time. Only you see this, unless you include it when you share." onClose={close}>
      {!country && <PhotoPicker ids={cover} max={1} label="Cover photo" onChange={(ids) => setCover(ids[0])} />}
      {rows.map((p, i) => (
        <div key={p.key} className="point">
          <div className="point-top">
            <select className="input" aria-label={`Topic ${i + 1}`} value={p.topic} onChange={(e) => change(p.key, { topic: e.target.value as Topic })}>
              {TOPICS.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            {(['good', 'bad'] as const).map((m) => (
              <button key={m} className={`chip point-mark ${m} ${p.mark === m ? 'on' : ''}`} aria-pressed={p.mark === m} onClick={() => change(p.key, { mark: p.mark === m ? undefined : m })}>
                {MARK[m][0]} {MARK[m][1]}
              </button>
            ))}
            <button className="point-x" aria-label={`Remove takeaway ${i + 1}`} onClick={() => setRows((all) => all.filter((x) => x.key !== p.key))}>
              <Icon name="close" size={16} />
            </button>
          </div>
          <textarea className="input" rows={2} aria-label={`Takeaway ${i + 1}`} placeholder={TOPIC_HINT[p.topic]} value={p.text} onChange={(e) => change(p.key, { text: e.target.value })} />
        </div>
      ))}
      <button className="link trip-add" onClick={() => setRows((all) => [...all, { topic: all.at(-1)?.topic ?? 'Other', text: '', key: Math.max(-1, ...all.map((x) => x.key)) + 1 }])}>
        + Add another
      </button>
      <div className="row">
        <button
          className="btn primary"
          onClick={() => {
            const n: CityNote = { at: today(), points: rows.map(cleanPoint).filter((p) => !!p) }
            if (cover1) n.cover = cover1
            if (note?.cover && note.cover !== cover1) dropPhotos([note.cover], uid)
            onSave(city, n.points!.length || (n.cover && !country) ? n : undefined)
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
        <Icon name="note" size={15} /> Add {city} takeaways
      </button>
    )
  return (
    <div className="city-note" onClick={onEdit} role="button" tabIndex={0}>
      <div className="city-note-head">
        <b>{city} takeaways</b>
        <small>{monthLabel(note!.at)}</small>
        <span className="link">Edit</span>
      </div>
      <Points note={note} links />
    </div>
  )
}
