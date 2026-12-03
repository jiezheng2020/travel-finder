import { FOOD_JA } from './areas'
import type { Place } from './types'

/**
 * Tabelog has no public API and blocks automated lookups, so the app cannot
 * check a restaurant's Tabelog page itself. Instead it builds links that open
 * Tabelog's own search, which is the closest thing to a direct hand-off.
 */
// Links go to Tabelog's English pages (tabelog.com/en/...), which mirror the Japanese paths.
const TABELOG_SEARCH = 'https://tabelog.com/en/rstLst/'

/** Point a Tabelog link (for example one pasted from the Japanese site) at the English page. */
export function tabelogEnglish(url: string): string {
  try {
    const u = new URL(url)
    if (!/^(www\.)?tabelog\.com$/.test(u.hostname)) return url // short links and subdomains: leave alone
    if (/^\/(en|cn|tw|kr)(\/|$)/.test(u.pathname)) return url
    u.pathname = '/en' + u.pathname
    return u.toString()
  } catch {
    return url
  }
}

function tabelogQuery(params: Record<string, string>): string {
  // `sk` is Tabelog's keyword box and `sa` its area box; `sw` mirrors the keyword.
  const q = new URLSearchParams({ vs: '1', ...params })
  if (params.sk) q.set('sw', params.sk)
  return `${TABELOG_SEARCH}?${q.toString()}`
}

/**
 * Tabelog's search matches names as written in Japanese, which the result
 * list doesn't have. tabelog.html looks up the place's Japanese name (one
 * small Google request, cached) and forwards to Tabelog's search for it.
 */
export function tabelogLookupUrl(p: Place): string {
  const q = new URLSearchParams({ id: p.id, name: p.name })
  return `./tabelog.html?${q.toString()}`
}

/** Fallback: a Google search limited to tabelog.com. */
export function tabelogViaGoogleUrl(p: Place): string {
  const area = p.address.split(',').slice(-3, -1).join(' ').trim()
  const q = `${p.name} ${area} site:tabelog.com`
  return `https://www.google.com/search?q=${encodeURIComponent(q)}`
}

export function tabelogUrl(p: Place): string {
  return p.tabelogUrl ? tabelogEnglish(p.tabelogUrl) : tabelogLookupUrl(p)
}

/**
 * Open Tabelog's own listing for an area, to browse what it has there.
 *
 * Where Tabelog's page for the area is known, link to it. Otherwise put the
 * area's Japanese name into the keyword search: Tabelog matches keywords
 * against each restaurant's name and details (address, nearest station), which
 * narrows the list to that area. Tabelog's separate area box only accepts
 * areas picked from its own menu, so it can't be filled in from a link.
 */
export function tabelogBrowseUrl(o: { areaJa: string; areaPath?: string; keyword?: string }): string {
  const kw = o.keyword?.trim()
  const kwJa = kw ? (FOOD_JA[kw.toLowerCase()] ?? kw) : ''
  if (o.areaPath) {
    const base = `https://tabelog.com/en/${o.areaPath}/rstLst/`
    return kwJa ? `${base}?${new URLSearchParams({ sk: kwJa, sw: kwJa }).toString()}` : base
  }
  return tabelogQuery({ sk: [o.areaJa, kwJa].filter(Boolean).join(' ') })
}

export function directionsUrl(p: Place, app: 'apple' | 'google' = 'google'): string {
  if (app === 'apple') {
    const q = new URLSearchParams({ daddr: `${p.location.lat},${p.location.lng}`, dirflg: 'w', q: p.name })
    return `https://maps.apple.com/?${q.toString()}`
  }
  return `https://www.google.com/maps/dir/?api=1&destination=${p.location.lat},${p.location.lng}&destination_place_id=${encodeURIComponent(p.id)}&travelmode=walking`
}

export function isTabelogUrl(s: string): boolean {
  try {
    const u = new URL(s.trim())
    return /(^|\.)tabelog\.com$/.test(u.hostname)
  } catch {
    return false
  }
}
