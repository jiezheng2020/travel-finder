import { useState } from 'react'
import type { CloudSync } from '../sync'
import { Account } from './Account'
import { Icon } from './Icon'

/** First screen: sign in, or carry on without an account. */
export function Welcome({ cloud, onGuest }: { cloud: CloudSync; onGuest: () => void }) {
  return (
    <div className="gate">
      <div className="gate-card">
        <div className="gate-logo">
          <img src="./logo.svg" alt="" width="84" height="84" />
        </div>
        <h1>Japan Finder</h1>
        <p className="hint">Restaurants and clothing shops near you, with Tabelog one tap away.</p>
        <Account cloud={cloud} />
        <div className="gate-or">or</div>
        <button className="btn" onClick={onGuest}>
          Continue as guest
        </button>
        <p className="hint">Guests keep everything on this device only. You can sign in later from Settings.</p>
      </div>
    </div>
  )
}

/** Shown after sign-in (or guest) when there is no Google Places key yet. */
export function KeySetup({
  cloud,
  onSave,
  onSkip,
}: {
  cloud: CloudSync
  onSave: (key: string) => void
  onSkip: () => void
}) {
  const [key, setKey] = useState('')
  return (
    <div className="gate">
      <div className="gate-card">
        <div className="gate-logo"><Icon name="key" size={40} /></div>
        <h1>One more step</h1>
        <p className="hint">
          Searching uses your own Google Places API key.{' '}
          {cloud.user
            ? 'Paste it once and it is saved to your account for every device.'
            : 'Paste it here and it is stored on this device.'}
        </p>
        <input
          className="input"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          placeholder="AIza…"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
        />
        <button className="btn primary" disabled={!key.trim()} onClick={() => onSave(key.trim())}>
          Save and continue
        </button>
        <a
          className="link"
          href="https://github.com/jiezheng2020/travel-finder#getting-a-google-places-api-key-about-5-minutes"
          target="_blank"
          rel="noreferrer"
        >
          How do I get a key?
        </a>
        <button className="link" onClick={onSkip}>
          Skip for now
        </button>
        {cloud.user && (
          <button className="link" onClick={() => cloud.signOut()}>
            Signed in as {cloud.user.email ?? 'your account'} · Sign out
          </button>
        )}
      </div>
    </div>
  )
}

export function Splash({ text }: { text: string }) {
  return (
    <div className="gate">
      <div className="gate-card">
        <div className="gate-logo">
          <img src="./logo.svg" alt="" width="84" height="84" />
        </div>
        <p className="hint">{text}</p>
      </div>
    </div>
  )
}
