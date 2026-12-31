import { useCallback, useContext, useEffect, useState } from 'react'
import { NotesContext } from '../notes'
import { endShare, makeShort, myShares, type ShareInfo, type ShareKind } from '../shares'

/**
 * The buttons on a share sheet. Signed in, nothing goes online until you tap
 * Create link; then there is a short link to send. Signed out, or if saving
 * fails, the link carries everything itself and is long.
 */
export function ShareLink({ kind, title, code, longLink }: { kind: ShareKind; title: string; code: string; longLink: (code: string) => string }) {
  const uid = useContext(NotesContext)?.uid
  const [made, setMade] = useState<{ code: string; url: string; long?: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState('')
  const [mine, setMine] = useState<ShareInfo[]>([])
  const [failed, setFailed] = useState(false)
  // Going back to options already shared reuses that link.
  const [before, setBefore] = useState<Record<string, string>>({})

  const load = useCallback(() => {
    if (uid) myShares(uid, kind).then(setMine, () => {})
  }, [uid, kind])
  useEffect(load, [load])

  const known = before[code]
  const url = !code ? '' : !uid ? longLink(code) : made?.code === code ? made.url : (known ?? '')
  const long = !uid || (made?.code === code && made.long)

  const create = async () => {
    setBusy(true)
    try {
      const short = await makeShort(uid!, kind, title, code)
      setBefore((all) => ({ ...all, [code]: short }))
      setMade({ code, url: short })
      load()
    } catch {
      setMade({ code, url: longLink(code), long: true })
    }
    setBusy(false)
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(url)
    } catch {
      window.prompt('Copy this link', url)
    }
  }
  const end = async (id: string) => {
    setFailed(false)
    try {
      await endShare(id)
      setBefore((all) => Object.fromEntries(Object.entries(all).filter(([, u]) => !u.endsWith(id))))
      setMade((m) => (m?.url.endsWith(id) ? null : m))
      setMine((all) => all.filter((x) => x.id !== id))
    } catch {
      setFailed(true)
    }
  }
  return (
    <>
      {!url ? (
        <button className="btn primary big" disabled={!code || busy} onClick={create}>
          {!code ? 'Preparing…' : busy ? 'Creating link…' : 'Create link'}
        </button>
      ) : (
        <>
          {!long && <p className="share-url">{url.replace(/^https?:\/\//, '')}</p>}
          {typeof navigator.share === 'function' && (
            <button className="btn primary big" onClick={() => navigator.share({ title, url }).catch(() => {})}>
              Share link
            </button>
          )}
          <button className="btn big" onClick={copy}>
            {copied === url ? 'Copied' : 'Copy link'}
          </button>
          {long && (
            <p className="hint">
              {uid ? "Couldn't save a short link just now, so this one is long but works the same." : 'Sign in from Settings to get short links.'} If an app won't send it, include fewer photos.
            </p>
          )}
        </>
      )}
      {mine.length > 0 && (
        <details className="my-links">
          <summary>Links you've made ({mine.length})</summary>
          {mine.map((x) => (
            <div key={x.id} className="my-link">
              <span>
                <b>{x.title}</b>
                <small>
                  {new Date(x.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} · …{x.id.slice(-4)}
                </small>
              </span>
              <button className="btn small" onClick={() => end(x.id)}>
                Turn off
              </button>
            </div>
          ))}
          {failed && <p className="error">Couldn't turn that off. Check your connection and try again.</p>}
        </details>
      )}
    </>
  )
}
