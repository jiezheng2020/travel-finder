import { useEffect, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'

/**
 * The app is cached on the phone, so a new version normally only appears after
 * closing and reopening it. This checks for one whenever the app comes back to
 * the front (and every ten minutes) and offers a one-tap update.
 */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh],
  } = useRegisterSW()
  const [waiting, setWaiting] = useState(false)

  useEffect(() => {
    const sw = navigator.serviceWorker
    if (!sw) return
    let reg: ServiceWorkerRegistration | undefined
    // A new version counts only when an older one is running this page.
    const note = () => {
      if (reg?.waiting && sw.controller) setWaiting(true)
    }
    const onFound = () => {
      const next = reg?.installing
      next?.addEventListener('statechange', () => next.state === 'installed' && note())
    }
    sw.ready.then((r) => {
      reg = r
      note()
      r.addEventListener('updatefound', onFound)
    })
    const check = () => {
      if (document.visibilityState !== 'visible' || !reg) return
      reg
        .update()
        .then(note)
        .catch(() => {})
    }
    document.addEventListener('visibilitychange', check)
    const timer = setInterval(check, 10 * 60 * 1000)
    return () => {
      document.removeEventListener('visibilitychange', check)
      clearInterval(timer)
      reg?.removeEventListener('updatefound', onFound)
    }
  }, [])

  // Switch to the waiting version and reload once it has taken over.
  const applyUpdate = async () => {
    let reloaded = false
    const reload = () => {
      if (reloaded) return
      reloaded = true
      location.reload()
    }
    navigator.serviceWorker?.addEventListener('controllerchange', reload)
    setTimeout(reload, 4000) // in case the hand-over event never arrives
    const reg = await navigator.serviceWorker?.getRegistration().catch(() => undefined)
    reg?.waiting?.postMessage({ type: 'SKIP_WAITING' })
  }

  if (!needRefresh && !waiting) return null
  return (
    <div className="update-bar" role="status">
      <span>A new version is ready.</span>
      <button className="btn primary small" onClick={applyUpdate}>
        Update
      </button>
    </div>
  )
}
