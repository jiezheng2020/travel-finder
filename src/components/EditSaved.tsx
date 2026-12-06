import { useState } from 'react'
import { isTabelogUrl } from '../links'
import type { Place } from '../types'

export function EditSaved({
  place,
  onSave,
  onClose,
}: {
  place: Place
  onSave: (p: Place) => void
  onClose: () => void
}) {
  const [note, setNote] = useState(place.note ?? '')
  const [tabelog, setTabelog] = useState(place.tabelogUrl ?? '')
  const bad = tabelog.trim() !== '' && !isTabelogUrl(tabelog)
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <h2>{place.name}</h2>
        <label className="label">Note</label>
        <textarea
          className="input"
          rows={3}
          placeholder="e.g. get the tsukemen, cash only"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        {place.category !== 'shopping' && (
          <>
            <label className="label">Tabelog link</label>
            <input
              className="input"
              placeholder="https://tabelog.com/…"
              value={tabelog}
              onChange={(e) => setTabelog(e.target.value)}
            />
            {bad && <p className="error">That doesn't look like a Tabelog link.</p>}
          </>
        )}
        <div className="row">
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn primary"
            disabled={bad}
            onClick={() => {
              onSave({ ...place, note: note.trim() || undefined, tabelogUrl: tabelog.trim() || undefined })
              onClose()
            }}
          >
            Save
          </button>
        </div>
      </div>
    </div>
  )
}
