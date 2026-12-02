import { useState } from 'react'
import type { CloudSync } from '../sync'

const STATUS: Record<string, string> = {
  syncing: 'Syncing…',
  synced: 'Synced',
  error: 'Sync problem',
}

/** Sign-in block shown in Settings. */
export function Account({ cloud }: { cloud: CloudSync }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [info, setInfo] = useState('')

  if (!cloud.enabled) {
    return <p className="hint">Accounts are not set up yet, so everything is saved on this device only.</p>
  }

  const go = async (f: () => Promise<boolean>) => {
    setBusy(true)
    setInfo('')
    await f()
    setBusy(false)
  }

  if (cloud.user) {
    return (
      <>
        <div className="account-row">
          <div>
            <strong>{cloud.user.email ?? 'Signed in'}</strong>
            <div className={`hint ${cloud.status === 'error' ? 'error' : ''}`}>
              {STATUS[cloud.status] ?? ''} · favorites, notes and API key sync across your devices
            </div>
          </div>
          <button className="btn small" onClick={() => go(cloud.signOut)} disabled={busy}>
            Sign out
          </button>
        </div>
        {cloud.error && <p className="error">{cloud.error}</p>}
      </>
    )
  }

  return (
    <>
      <p className="hint">Sign in to keep favorites, notes and your API key in sync on every device.</p>
      <button className="btn" onClick={() => go(cloud.signInGoogle)} disabled={busy}>
        Continue with Google
      </button>
      <input
        className="input"
        type="email"
        placeholder="Email"
        autoComplete="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <input
        className="input"
        type="password"
        placeholder="Password"
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      <div className="row">
        <button
          className="link"
          disabled={busy || !email}
          onClick={() =>
            go(async () => {
              const ok = await cloud.resetPassword(email)
              if (ok) setInfo('Password reset email sent.')
              return ok
            })
          }
        >
          Forgot password
        </button>
        <button
          className="btn"
          disabled={busy || !email || !password}
          onClick={() => go(() => cloud.createAccount(email, password))}
        >
          Create account
        </button>
        <button
          className="btn primary"
          disabled={busy || !email || !password}
          onClick={() => go(() => cloud.signInEmail(email, password))}
        >
          Sign in
        </button>
      </div>
      {info && <p className="hint">{info}</p>}
      {cloud.error && <p className="error">{cloud.error}</p>}
    </>
  )
}
