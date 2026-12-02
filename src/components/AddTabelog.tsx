import { useState } from 'react'
import { isTabelogUrl } from '../links'
import { findPlaceByName } from '../places'
import type { LatLng, Place } from '../types'

/**
 * Save a restaurant found on Tabelog. Paste what the Tabelog app's Share
 * button gives you (name + link), or the link alone and type the name.
 * We look the name up on Google to put it on the map.
 */
export function AddTabelog({
  apiKey,
  near,
  onAdd,
  onClose,
}: {
  apiKey: string
  near?: LatLng
  onAdd: (p: Place) => void
  onClose: () => void
}) {
  const [text, setText] = useState('')
  const [name, setName] = useState('')
  const [matches, setMatches] = useState<Place[] | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const url = text.match(/https?:\/\/\S*tabelog\.com\S*/)?.[0] ?? ''
  const sharedName = text.replace(url, '').replace(/[-–|:]\s*$/, '').split('\n')[0].trim()

  const lookup = async () => {
    setError('')
    const q = (name || sharedName).trim()
    if (!q) {
      setError('Add the restaurant name so it can be placed on the map.')
      return
    }
    setBusy(true)
    try {
      const found = await findPlaceByName(apiKey, q, 'food', near)
      setMatches(found)
      if (found.length === 0) setError('No match on the map. Try the Japanese name or add the area.')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <h2>Save from Tabelog</h2>
        <p className="hint">
          In Tabelog, tap Share on a restaurant and copy the link, then paste it here.
        </p>
        <textarea
          className="input"
          rows={3}
          placeholder="Paste a Tabelog link (and name)"
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            setMatches(null)
          }}
        />
        {text && !isTabelogUrl(url) && <p className="error">That doesn't look like a Tabelog link.</p>}
        <input
          className="input"
          placeholder={sharedName ? `Name: ${sharedName}` : 'Restaurant name'}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <div className="row">
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" onClick={lookup} disabled={busy || !isTabelogUrl(url)}>
            {busy ? 'Finding…' : 'Find it'}
          </button>
        </div>
        {error && <p className="error">{error}</p>}
        {matches && matches.length > 0 && (
          <>
            <p className="hint">Which one is it?</p>
            <ul className="match-list">
              {matches.map((m) => (
                <li key={m.id}>
                  <button
                    onClick={() => {
                      onAdd({ ...m, tabelogUrl: url })
                      onClose()
                    }}
                  >
                    <strong>{m.name}</strong>
                    <small>{m.address}</small>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  )
}
