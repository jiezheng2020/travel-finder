import { useState } from 'react'
import type { CloudSync } from '../sync'
import { Account } from './Account'

export function Settings({
  apiKey,
  setApiKey,
  showPhotos,
  setShowPhotos,
  savedCount,
  onExport,
  onImport,
  onClose,
  cloud,
}: {
  apiKey: string
  setApiKey: (k: string) => void
  showPhotos: boolean
  setShowPhotos: (b: boolean) => void
  savedCount: number
  onExport: () => void
  onImport: (json: string) => void
  onClose: () => void
  cloud: CloudSync
}) {
  const [key, setKey] = useState(apiKey)
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <h2>Settings</h2>
        <label className="label">Account</label>
        <Account cloud={cloud} />
        <label className="label">Google Places API key</label>
        <input
          className="input"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          placeholder="AIza…"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
        />
        <p className="hint">
          {cloud.user ? 'Synced to your account.' : 'Stored only on this device.'}
        </p>
        <label className="toggle">
          <input type="checkbox" checked={showPhotos} onChange={(e) => setShowPhotos(e.target.checked)} />
          Show photos (uses more of the free Google quota)
        </label>
        <label className="label">Saved places ({savedCount})</label>
        <div className="row">
          <button className="btn" onClick={onExport}>
            Back up
          </button>
          <label className="btn">
            Restore
            <input
              type="file"
              accept="application/json"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0]
                if (f) onImport(await f.text())
              }}
            />
          </label>
        </div>
        <div className="row">
          <button
            className="btn primary"
            onClick={() => {
              setApiKey(key.trim())
              onClose()
            }}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  )
}
