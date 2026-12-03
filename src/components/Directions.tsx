import { useState } from 'react'
import { createPortal } from 'react-dom'
import { directionsUrl } from '../links'
import { setMapsApp, useMapsApp } from '../prefs'
import type { Place } from '../types'

/** Directions link. Opens the maps app chosen in Settings, or asks which one to use. */
export function Directions({ place, className = 'btn' }: { place: Place; className?: string }) {
  const app = useMapsApp()
  const [asking, setAsking] = useState(false)
  const [remember, setRemember] = useState(false)
  if (app !== 'ask') {
    return (
      <a className={className} href={directionsUrl(place, app)} target="_blank" rel="noreferrer">
        Directions
      </a>
    )
  }
  const pick = (choice: 'apple' | 'google') => {
    if (remember) setMapsApp(choice)
    setAsking(false)
  }
  return (
    <>
      <button className={className} onClick={() => setAsking(true)}>
        Directions
      </button>
      {asking &&
        createPortal(
          <div className="sheet-backdrop" onClick={() => setAsking(false)}>
            <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Open directions in">
              <h2>Open directions in</h2>
              <p className="hint">{place.name}</p>
              <a className="btn big" href={directionsUrl(place, 'apple')} target="_blank" rel="noreferrer" onClick={() => pick('apple')}>
                Apple Maps
              </a>
              <a className="btn big" href={directionsUrl(place, 'google')} target="_blank" rel="noreferrer" onClick={() => pick('google')}>
                Google Maps
              </a>
              <label className="toggle">
                <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
                Always use the one I pick (change it in Settings)
              </label>
              <button className="link" onClick={() => setAsking(false)}>
                Cancel
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
