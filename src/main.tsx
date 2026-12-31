import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/dm-sans/latin-400.css'
import '@fontsource/dm-sans/latin-500.css'
import '@fontsource/dm-sans/latin-700.css'
import '@fontsource/shippori-mincho/latin-500.css'
import '@fontsource/shippori-mincho/latin-700.css'
import './index.css'
import App from './App.tsx'
import { UpdatePrompt } from './components/UpdatePrompt'
import { Intro, Preview } from './components/Logo'
import { SharedPlan } from './components/SharedPlan'
import { SHARE_HASH } from './plan'
import { SharedTrip } from './components/SharedTrip'
import { TRIP_HASH, VIEW_HASH } from './trips'
import { SHORT_HASH } from './shares'

// Some apps rewrite the "=" in a link; put it back so a shared plan still opens.
if (/^#plan%3D/i.test(location.hash)) history.replaceState(null, '', location.pathname + '#plan=' + location.hash.slice(9))
if (/^#trip%3D/i.test(location.hash)) history.replaceState(null, '', location.pathname + TRIP_HASH + location.hash.slice(9))
if (/^#view%3D/i.test(location.hash)) history.replaceState(null, '', location.pathname + VIEW_HASH + location.hash.slice(9))
for (const h of Object.values(SHORT_HASH)) {
  const coded = h.replace('=', '%3D')
  if (location.hash.toUpperCase().startsWith(coded.toUpperCase())) history.replaceState(null, '', location.pathname + h + location.hash.slice(coded.length))
}
const PLAN = [SHARE_HASH, SHORT_HASH.plan]
const VIEW = [VIEW_HASH, SHORT_HASH.trip]
const starts = (hash: string, list: string[]) => list.some((h) => hash.startsWith(h))
// The page reads its address once, at start. If the app is already open when a
// shared plan link arrives (or the link is pasted into the same tab), start over.
window.addEventListener('hashchange', (e) => {
  const old = new URL(e.oldURL).hash
  const was = starts(old, [...PLAN, ...VIEW])
  const is = starts(location.hash, [...PLAN, ...VIEW, TRIP_HASH])
  if (was || is) location.reload()
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {location.hash === '#preview' ? (
      <Preview />
    ) : starts(location.hash, PLAN) ? (
      <SharedPlan />
    ) : starts(location.hash, VIEW) ? (
      <SharedTrip />
    ) : (
      <>
        <Intro />
        <App />
        <UpdatePrompt />
      </>
    )}
  </StrictMode>,
)
