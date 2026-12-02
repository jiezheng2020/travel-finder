import type { Place } from './types'

/**
 * Tabelog has no public API, so we hand off to a search that lands on the
 * matching Tabelog page. Including the address keeps chains from matching
 * the wrong branch.
 */
export function tabelogSearchUrl(p: Place): string {
  const area = p.address.split(',').slice(-3, -1).join(' ').trim()
  const q = `${p.name} ${area} site:tabelog.com`
  return `https://www.google.com/search?q=${encodeURIComponent(q)}`
}

export function tabelogUrl(p: Place): string {
  return p.tabelogUrl || tabelogSearchUrl(p)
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
