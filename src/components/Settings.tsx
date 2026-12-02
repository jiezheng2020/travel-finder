import { useEffect, useState } from 'react'
import { FREE, LABEL, LIMIT, getUsage, onUsageChange, type UsageKind } from '../usage'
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
  const [usage, setUsage] = useState(getUsage)
  useEffect(() => onUsageChange(() => setUsage(getUsage())), [])
  const [allowPaid, setAllowPaid] = useState(() => localStorage.getItem('allowPaid') === 'true')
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
          Load photos automatically (off: tap a card to load its photo)
        </label>
        <label className="label">Google usage this month</label>
        <div className="usage">
          {(Object.keys(LABEL) as UsageKind[]).map((k) => (
            <div key={k} className="usage-row">
              <span>{LABEL[k]}</span>
              <span className={usage[k] >= LIMIT[k] ? 'error' : ''}>
                {usage[k].toLocaleString()} / {FREE[k].toLocaleString()}
              </span>
              <div className="usage-bar">
                <i style={{ width: `${Math.min(100, (usage[k] / FREE[k]) * 100)}%` }} />
              </div>
            </div>
          ))}
        </div>
        <p className="hint">
          The second number is Google's free monthly allowance. The app stops just before it, so you are not
          charged. {cloud.user ? 'Counted across all your signed-in devices.' : 'Counted on this device.'}{' '}
          Resets on the 1st.
        </p>
        <label className="toggle">
          <input
            type="checkbox"
            checked={allowPaid}
            onChange={(e) => {
              setAllowPaid(e.target.checked)
              localStorage.setItem('allowPaid', String(e.target.checked))
            }}
          />
          Keep working past the free allowance (Google will bill you)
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
