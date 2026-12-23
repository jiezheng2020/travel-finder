import { useContext, useState } from 'react'
import { CITIES } from '../areas'
import {
  CITY_FIELDS,
  NotesContext,
  VERDICT_LABEL,
  hasCityNote,
  hasNote,
  makeNote,
  monthLabel,
  noteCity,
  placeFromNote,
  today,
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
  if (!hasNote(note)) return null
  return (
    <div className={`note ${onClick ? 'tappable' : ''}`} onClick={onClick}>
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
  onSave,
  onClose,
}: {
  place: Place
  note?: PlaceNote
  onSave: (id: string, n: PlaceNote | undefined) => void
  onClose: () => void
}) {
  const [text, setText] = useState(note?.text ?? '')
  const [verdict, setVerdict] = useState<Verdict | undefined>(note?.verdict)
  const save = () => {
    onSave(place.id, makeNote(place, text, verdict))
    onClose()
  }
  return (
    <Sheet
      title={place.name}
      hint={note?.at ? `Your note · last changed ${monthLabel(note.at)}` : 'Only you see this, unless you share with notes on.'}
      onClose={onClose}
    >
      <div className="chips">
        {(['again', 'skip'] as const).map((v) => (
          <button key={v} className={`chip verdict-chip ${v} ${verdict === v ? 'on' : ''}`} onClick={() => setVerdict(verdict === v ? undefined : v)}>
            {VERDICT_LABEL[v]}
          </button>
        ))}
      </div>
      <textarea
        className="input"
        rows={5}
        autoFocus={!note}
        placeholder={
          place.category === 'shopping'
            ? 'e.g. tax-free over ¥5,000, sizes run small'
            : 'e.g. get the tsukemen, cash only, queue was 40 min at noon'
        }
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <div className="row">
        {hasNote(note) && (
          <button
            className="btn"
            onClick={() => {
              onSave(place.id, undefined)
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

/** Write or change what you learned about a city. */
export function CityNoteSheet({
  city,
  note,
  onSave,
  onClose,
}: {
  city: string
  note?: CityNote
  onSave: (city: string, n: CityNote | undefined) => void
  onClose: () => void
}) {
  const [draft, setDraft] = useState<CityNote>(note ?? {})
  return (
    <Sheet title={`${city} notes`} hint="What to do and not do next time. Only you see this." onClose={onClose}>
      {CITY_FIELDS.map((f) => (
        <label key={f.key} className="label city-field">
          {f.label}
          <textarea
            className="input"
            rows={3}
            placeholder={f.placeholder}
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
        <Icon name="note" size={15} /> Add {city} notes: what to do and not do
      </button>
    )
  return (
    <div className="city-note" onClick={onEdit} role="button" tabIndex={0}>
      <div className="city-note-head">
        <b>{city} notes</b>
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

/** Saved > Notes: every city note and place note, grouped by city. */
export function NotesView({
  notes,
  cityNotes,
  saved,
  onEditCity,
  onShowOnMap,
}: {
  notes: PlaceNotes
  cityNotes: CityNotes
  saved: Place[]
  onEditCity: (city: string) => void
  onShowOnMap: (p: Place) => void
}) {
  const ctx = useContext(NotesContext)
  const [filter, setFilter] = useState<'all' | Verdict>('all')
  const byId = new Map(saved.map((p) => [p.id, p]))
  const entries = Object.entries(notes)
    .filter(([, n]) => hasNote(n) && (filter === 'all' || n.verdict === filter))
    .sort((a, b) => (b[1].at ?? '').localeCompare(a[1].at ?? ''))
  const cities = [...CITIES, 'Other'] as string[]
  const total = Object.values(notes).filter(hasNote).length
  return (
    <div className="notes-view">
      {total > 0 && (
        <div className="chips">
          {(['all', 'again', 'skip'] as const).map((f) => (
            <button key={f} className={`chip ${filter === f ? 'on' : ''}`} onClick={() => setFilter(f)}>
              {f === 'all' ? 'All notes' : VERDICT_LABEL[f]}
            </button>
          ))}
        </div>
      )}
      {cities.map((city) => {
        const here = entries.filter(([, n]) => noteCity(n) === city)
        if (city === 'Other' && here.length === 0) return null
        return (
          <section key={city} className="notes-city">
            <h3>{city}</h3>
            {filter === 'all' && <CityNoteCard city={city} note={cityNotes[city]} onEdit={() => onEditCity(city)} />}
            {here.map(([id, n]) => {
              const p = byId.get(id) ?? placeFromNote(id, n)
              return (
                <article key={id} className="note-row">
                  <div className="note-row-head" onClick={() => ctx?.openNote(p)}>
                    <b>{n.name}</b>
                    <small>{monthLabel(n.at)}</small>
                  </div>
                  <NoteBox note={n} onClick={() => ctx?.openNote(p)} />
                  <div className="note-row-actions">
                    <Directions place={p} className="link" />
                    {byId.has(id) && (
                      <button className="link" onClick={() => onShowOnMap(p)}>
                        Map
                      </button>
                    )}
                    {!byId.has(id) && <span className="hint">Not in Saved</span>}
                  </div>
                </article>
              )
            })}
          </section>
        )
      })}
      {total === 0 && (
        <p className="hint">
          Tap the note button on any place to write what you thought of it, and whether you'd go again. Notes stay here even if you take the heart off.
        </p>
      )}
    </div>
  )
}
