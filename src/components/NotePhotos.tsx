import { useContext, useEffect, useRef, useState } from 'react'
import { NotesContext } from '../notes'
import { deletePhoto, loadPhoto, savePhoto, shrink } from '../photos'
import { Full } from './SharedPlan'

/** Loads your photos by id (this device first, then your account). */
export function usePhotos(ids: string[]) {
  const uid = useContext(NotesContext)?.uid
  const [urls, setUrls] = useState<Record<string, string>>({})
  const key = ids.join(',')
  useEffect(() => {
    let off = false
    for (const id of ids)
      loadPhoto(id, uid).then((u) => {
        if (u && !off) setUrls((m) => (m[id] ? m : { ...m, [id]: u }))
      })
    return () => {
      off = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, uid])
  return urls
}

/** A row of your photos; tap one for full screen. */
export function NotePhotos({ ids, size = 'small' }: { ids?: string[]; size?: 'small' | 'cover' }) {
  const urls = usePhotos(ids ?? [])
  const [full, setFull] = useState<number | null>(null)
  if (!ids?.length) return null
  const ready = ids.filter((id) => urls[id])
  return (
    <div className={`note-photos ${size}`} onClick={(e) => e.stopPropagation()}>
      {ids.map((id) =>
        urls[id] ? (
          <button key={id} className="note-photo" onClick={() => setFull(ready.indexOf(id))} aria-label="Open photo">
            <img src={urls[id]} alt="" />
          </button>
        ) : (
          <span key={id} className="note-photo loading" />
        ),
      )}
      {full !== null && <Full urls={ready.map((id) => urls[id])} start={full} onClose={() => setFull(null)} />}
    </div>
  )
}

/**
 * Pick photos from the phone inside a note sheet. New photos are stored right
 * away; `discard` removes the ones added since the sheet opened (on Close).
 */
export function PhotoPicker({
  ids,
  onChange,
  max = 8,
  label = 'Add photos',
}: {
  ids: string[]
  onChange: (ids: string[]) => void
  max?: number
  label?: string
}) {
  const uid = useContext(NotesContext)?.uid
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const urls = usePhotos(ids)
  const add = async (files: FileList | null) => {
    if (!files?.length) return
    setBusy(true)
    setError('')
    const added: string[] = []
    try {
      for (const f of [...files].slice(0, max - ids.length)) added.push(await savePhoto(await shrink(f), uid))
    } catch (e) {
      setError((e as Error).message || 'Could not add that photo.')
    } finally {
      setBusy(false)
      if (added.length) onChange([...ids, ...added])
    }
  }
  return (
    <div className="photo-picker">
      <div className="note-photos small">
        {ids.map((id) => (
          <span key={id} className="note-photo">
            {urls[id] ? <img src={urls[id]} alt="" /> : null}
            <button className="photo-remove" onClick={() => onChange(ids.filter((x) => x !== id))} aria-label="Remove photo">
              ×
            </button>
          </span>
        ))}
        {ids.length < max && (
          <button className="note-photo add" onClick={() => input.current?.click()} disabled={busy}>
            {busy ? '…' : '+'}
            <small>{busy ? 'Adding' : label}</small>
          </button>
        )}
      </div>
      <input ref={input} type="file" accept="image/*" multiple={max > 1} hidden onChange={(e) => add(e.target.files).then(() => (e.target.value = ''))} />
      {error && <p className="error">{error}</p>}
      {!uid && <p className="hint">You're not signed in, so photos stay on this phone only.</p>}
    </div>
  )
}

/** Delete photos that were taken out of a note, from the device and the account. */
export const dropPhotos = (ids: string[], uid?: string) => ids.forEach((id) => deletePhoto(id, uid))
