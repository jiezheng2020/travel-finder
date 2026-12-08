import { FOOD_JA } from './areas'
import type { Place } from './types'

/**
 * Tabelog has no public API and blocks automated lookups, so the app cannot
 * check a restaurant's Tabelog page itself. Instead it builds links that open
 * Tabelog's own search, which is the closest thing to a direct hand-off.
 */
// Links go to Tabelog's English pages (tabelog.com/en/...), which mirror the Japanese paths.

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

/**
 * Tabelog's region for a place, read from its address. A search with no region
 * lets Tabelog read the first word of a name as a place (青山 in "青山 おとと"
 * became Aoyama Station in Aichi), so searches are pinned to the region.
 */
const PREFS: [RegExp, string][] = [
  [/\bTokyo\b|東京都/i, 'tokyo'],
  [/\bOsaka\b|大阪府/i, 'osaka'],
  [/\bHokkaido\b|\bSapporo\b|北海道/i, 'hokkaido'],
  [/\bKyoto\b|京都府/i, 'kyoto'],
  [/\bKanagawa\b|\bYokohama\b|神奈川県/i, 'kanagawa'],
  [/\bChiba\b|千葉県/i, 'chiba'],
  [/\bSaitama\b|埼玉県/i, 'saitama'],
  [/\bHyogo\b|\bKobe\b|兵庫県/i, 'hyogo'],
  [/\bNara\b|奈良県/i, 'nara'],
]
export function tabelogPref(address: string | undefined): string | undefined {
  return address ? PREFS.find(([re]) => re.test(address))?.[1] : undefined
}

/** Tabelog names don't carry bracketed marketing text. */
export const cleanName = (n: string) => n.replace(/[【（(\[][^】）)\]]*[】）)\]]/g, ' ').replace(/\s+/g, ' ').trim()

/** Tabelog's search for a restaurant name, inside its region when that is known. */
export function tabelogSearchUrl(name: string, pref?: string): string {
  const kw = cleanName(name)
  const q = new URLSearchParams({ vs: '1', sk: kw, sw: kw })
  return `https://tabelog.com/en/${pref ? pref + '/' : ''}rstLst/?${q.toString()}`
}


/**
 * Tabelog's search matches names as written in Japanese, which the result
 * list doesn't have. tabelog.html looks up the place's Japanese name (one
 * small Google request, cached) and forwards to Tabelog's search for it.
 */
export function tabelogLookupUrl(p: Place): string {
  const q = new URLSearchParams({ id: p.id, name: p.name })
  const pref = tabelogPref(p.address)
  if (pref) q.set('pref', pref)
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
export function tabelogBrowseUrl(o: { areaJa: string; areaPath?: string; keyword?: string; pref?: string }): string {
  // Only a kind of food narrows the list ("ramen" becomes ラーメン). Anything else
  // typed in the search box, such as a restaurant's name, is left out: with it
  // Tabelog searched for "浅草 Tonkatsu hajime" instead of listing Asakusa.
  const kwJa = FOOD_JA[o.keyword?.trim().toLowerCase() ?? ''] ?? ''
  if (o.areaPath) {
    const base = `https://tabelog.com/en/${o.areaPath}/rstLst/`
    return kwJa ? `${base}?${new URLSearchParams({ sk: kwJa, sw: kwJa }).toString()}` : base
  }
  const sk = [o.areaJa, kwJa].filter(Boolean).join(' ')
  // Inside the prefecture when known, so a same-named place elsewhere in Japan can't match.
  return `https://tabelog.com/en/${o.pref ? o.pref + '/' : ''}rstLst/?${new URLSearchParams({ vs: '1', sk, sw: sk }).toString()}`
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
