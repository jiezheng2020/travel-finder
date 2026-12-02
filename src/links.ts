import { FOOD_JA } from './areas'
import type { LatLng, Place } from './types'

/**
 * Tabelog has no public API and blocks automated lookups, so the app cannot
 * check a restaurant's Tabelog page itself. Instead it builds links that open
 * Tabelog's own search, which is the closest thing to a direct hand-off.
 */
const TABELOG_SEARCH = 'https://tabelog.com/rstLst/'

function tabelogQuery(params: Record<string, string>): string {
  // `sk` is Tabelog's keyword box and `sa` its area box; `sw` mirrors the keyword.
  const q = new URLSearchParams({ vs: '1', ...params })
  if (params.sk) q.set('sw', params.sk)
  return `${TABELOG_SEARCH}?${q.toString()}`
}

/**
 * Tabelog's keyword search matches phone numbers, and a phone number points
 * at exactly one restaurant whatever language its name is written in.
 * Returns null when Google has no phone number for the place.
 */
export function tabelogDirectUrl(p: Place): string | null {
  return p.phone ? tabelogQuery({ sk: p.phone.trim() }) : null
}

/** Fallback: a Google search limited to tabelog.com. */
export function tabelogViaGoogleUrl(p: Place): string {
  const area = p.address.split(',').slice(-3, -1).join(' ').trim()
  const q = `${p.name} ${area} site:tabelog.com`
  return `https://www.google.com/search?q=${encodeURIComponent(q)}`
}

export function tabelogUrl(p: Place): string {
  return p.tabelogUrl || tabelogDirectUrl(p) || tabelogViaGoogleUrl(p)
}

/** Open Tabelog's own listing for a spot or an area, to browse what it has there. */
export function tabelogBrowseUrl(o: { center?: LatLng; areaJa?: string; keyword?: string }): string {
  const params: Record<string, string> = {}
  const kw = o.keyword?.trim()
  if (kw) params.sk = FOOD_JA[kw.toLowerCase()] ?? kw
  if (o.areaJa) params.sa = o.areaJa
  else if (o.center) {
    params.lat = o.center.lat.toFixed(6)
    params.lon = o.center.lng.toFixed(6)
  }
  return tabelogQuery(params)
}

export function directionsUrl(p: Place): string {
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
