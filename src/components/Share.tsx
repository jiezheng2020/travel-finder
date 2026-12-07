import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { tabelogEnglish } from '../links'
import type { Place } from '../types'
import { bumpUsage, canUse } from '../usage'
import { Icon } from './Icon'

/** Link that opens this place in Google Maps on any phone. */
function mapsLink(p: Place): string {
  if (p.mapsUrl) return p.mapsUrl
  const q = new URLSearchParams({ api: '1', query: p.name, query_place_id: p.id })
  return `https://www.google.com/maps/search/?${q.toString()}`
}

function readJson<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '') as T
  } catch {
    return fallback
  }
}

/** Tabelog names don't carry bracketed marketing text. */
const clean = (n: string) => n.replace(/[【（(\[][^】）)\]]*[】）)\]]/g, ' ').replace(/\s+/g, ' ').trim()

/**
 * The place's name as written in Japanese, which is what Tabelog's search
 * matches. Shares the cache used by tabelog.html; one small lookup otherwise.
 */
export async function japaneseName(p: Place): Promise<string> {
  const cache = readJson<Record<string, string>>('jaNames', {})
  if (cache[p.id]) return cache[p.id]
  const key = readJson<string>('apiKey', '')
  if (!key || !canUse('lookup')) return p.name
  try {
    bumpUsage('lookup')
    const res = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(p.id)}?languageCode=ja`, {
      headers: { 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': 'displayName' },
      signal: AbortSignal.timeout(4000),
    })
    const ja = res.ok ? ((await res.json()).displayName?.text as string | undefined) : undefined
    if (!ja) return p.name
    try {
      localStorage.setItem('jaNames', JSON.stringify({ ...readJson<Record<string, string>>('jaNames', {}), [p.id]: ja }))
    } catch {
      /* storage full: fine */
    }
    return ja
  } catch {
    return p.name
  }
}

/**
 * A Tabelog link that works for whoever receives it: the linked page when
 * there is one, otherwise Tabelog's search for the place's name.
 */
async function tabelogLink(p: Place): Promise<string> {
  if (p.tabelogUrl) return tabelogEnglish(p.tabelogUrl)
  const name = clean(await japaneseName(p))
  return `https://tabelog.com/en/rstLst/?${new URLSearchParams({ vs: '1', sk: name, sw: name }).toString()}`
}

/**
 * Sends a place to someone: the phone's own share sheet where there is one,
 * otherwise the name and link are copied. Restaurants and cafés ask first
 * whether to send the Google Maps link or the Tabelog one.
 */
export function Share({ place, className = 'btn', iconOnly = false }: { place: Place; className?: string; iconOnly?: boolean }) {
  const [copied, setCopied] = useState(false)
  const [asking, setAsking] = useState(false)
  const tabelog = useRef<Promise<string> | null>(null)
  const hasTabelog = place.category !== 'shopping'

  const send = async (url: string) => {
    const text = place.address ? `${place.name}, ${place.address}` : place.name
    if (navigator.share) {
      try {
        await navigator.share({ title: place.name, text, url })
        return
      } catch (e) {
        if ((e as Error).name === 'AbortError') return // closed the share sheet
      }
    }
    try {
      await navigator.clipboard.writeText(`${text}\n${url}`)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      window.prompt('Copy this link', url)
    }
  }

  const open = () => {
    if (!hasTabelog) return void send(mapsLink(place))
    // Work the Tabelog link out now, so it is ready by the time it is picked.
    tabelog.current = tabelogLink(place)
    setAsking(true)
  }
  const pick = async (which: 'maps' | 'tabelog') => {
    const url = which === 'maps' ? mapsLink(place) : await (tabelog.current ?? tabelogLink(place))
    setAsking(false)
    await send(url)
  }

  return (
    <>
      <button className={className} onClick={open} aria-label={`Share ${place.name}`} title="Share">
        {iconOnly ? <Icon name={copied ? 'check' : 'share'} size={16} /> : copied ? 'Copied' : 'Share'}
      </button>
      {asking &&
        createPortal(
          <div className="sheet-backdrop" onClick={() => setAsking(false)}>
            <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Share">
              <h2>Share</h2>
              <p className="hint">{place.name}</p>
              <button className="btn big" onClick={() => pick('maps')}>
                Google Maps link
              </button>
              <button className="btn big" onClick={() => pick('tabelog')}>
                {place.tabelogUrl ? 'Tabelog page' : 'Tabelog search link'}
              </button>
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
