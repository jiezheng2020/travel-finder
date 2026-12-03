import { useState } from 'react'
import type { CloudSync } from '../sync'
import { Icon } from './Icon'
import { Logo } from './Logo'

/** First screen: sign in with Google, or carry on as a guest. */
export function Welcome({ cloud, onGuest }: { cloud: CloudSync; onGuest: () => void }) {
  const [busy, setBusy] = useState(false)
  return (
    <div className="gate">
      <div className="gate-card welcome">
        <div className="gate-logo">
          <Logo size={96} />
        </div>
        <h1>Japan Finder</h1>
        <p className="hint">Eat and shop your way around Japan.</p>
        <button
          className="google-btn"
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            await cloud.signInGoogle()
            setBusy(false)
          }}
        >
          <svg viewBox="0 0 48 48" width="22" height="22" aria-hidden="true">
            <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
            <path fill="#4285F4" d="M46.98 24.55c0-1.57-.150-3.09-.380-4.55H24v9.02h12.94c-.580 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
            <path fill="#FBBC05" d="M10.53 28.59c-.480-1.45-.760-2.99-.760-4.59s.270-3.14.760-4.59l-7.98-6.19C.920 16.46 0 20.12 0 24c0 3.88.920 7.54 2.56 10.78l7.97-6.19z" />
            <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
          </svg>
          <span>{busy ? 'Signing in…' : 'Continue with Google'}</span>
        </button>
        {cloud.error && <p className="error">{cloud.error}</p>}
        <button className="link guest-link" onClick={onGuest}>
          Continue as guest
        </button>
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
          <Logo motion="loop" />
        </div>
        <p className="hint">{text}</p>
      </div>
    </div>
  )
}
