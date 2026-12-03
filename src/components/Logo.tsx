import { useEffect, useState } from 'react'

/**
 * The Pin & Bowl logo, drawn inline so its parts can move.
 * `intro` plays once (the pin drops in, then the bowl and chopsticks arrive);
 * `loop` keeps bobbing for loading screens.
 */
export function Logo({ size = 84, motion }: { size?: number; motion?: 'intro' | 'loop' }) {
  return (
    <svg className={`logo ${motion ? `m-${motion}` : ''}`} viewBox="0 0 512 512" width={size} height={size} aria-hidden="true">
      <rect width="512" height="512" rx="112" fill="#b8301c" />
      <g className="l-all">
        <path d="M256 436C256 436 128 306 128 212a128 128 0 0 1 256 0c0 94-128 224-128 224Z" fill="#f5efe4" />
        <g className="l-bowl">
          <path d="M180 214h152a76 76 0 0 1-152 0Z" fill="#b8301c" />
          <rect x="226" y="286" width="60" height="14" rx="4" fill="#b8301c" />
        </g>
        <path className="l-sticks" d="M204 190l118-58M226 194l106-40" stroke="#1f1a17" strokeWidth="10" strokeLinecap="round" />
      </g>
    </svg>
  )
}

/**
 * Opening animation. It lives outside the app's screens (see main.tsx) so that
 * moving from the loading screen to the app never restarts it, and it is
 * skipped when the page reloads itself moments after opening (app updates).
 */
export function Intro({ force = false }: { force?: boolean }) {
  const [stage, setStage] = useState<'play' | 'fade' | 'done'>(() => {
    if (force) return 'play'
    try {
      const last = Number(sessionStorage.getItem('introAt') || 0)
      if (Date.now() - last < 15000) return 'done'
      sessionStorage.setItem('introAt', String(Date.now()))
    } catch {
      /* no storage: just play */
    }
    return 'play'
  })
  useEffect(() => {
    if (stage === 'done') return
    const quick = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const a = setTimeout(() => setStage('fade'), quick ? 300 : 2400)
    const b = setTimeout(() => setStage('done'), quick ? 500 : 2850)
    return () => {
      clearTimeout(a)
      clearTimeout(b)
    }
    // Runs once: the timers must not restart when the stage changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  if (stage === 'done') return null
  return (
    <div className={`intro ${stage}`} aria-hidden="true">
      <Logo size={132} motion="intro" />
      <div className="intro-name">Japan Finder</div>
    </div>
  )
}

/** Small looping logo with a line of text, for anything that takes a moment. */
export function Loader({ text }: { text: string }) {
  return (
    <div className="loader" role="status">
      <Logo size={56} motion="loop" />
      <span>{text}</span>
    </div>
  )
}

/** A page for looking at the animations on their own: open the app with #preview on the address. */
export function Preview() {
  const [run, setRun] = useState(0)
  return (
    <div className="gate">
      {run > 0 && <Intro key={run} force />}
      <div className="gate-card">
        <h1>Animations</h1>
        <p className="hint">Loading, large</p>
        <div className="gate-logo">
          <Logo size={132} motion="loop" />
        </div>
        <p className="hint">Loading, as it appears in lists and on the map</p>
        <Loader text="Finding restaurants…" />
        <button className="btn primary big" onClick={() => setRun((n) => n + 1)}>
          Replay opening animation
        </button>
        <a className="link" href="./">
          Back to the app
        </a>
      </div>
    </div>
  )
}
