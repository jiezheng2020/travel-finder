import { useState } from 'react'
import type { Place } from '../types'
import { Icon } from './Icon'

/** Link that opens this place in Google Maps on any phone. */
function shareUrl(p: Place): string {
  if (p.mapsUrl) return p.mapsUrl
  const q = new URLSearchParams({ api: '1', query: p.name, query_place_id: p.id })
  return `https://www.google.com/maps/search/?${q.toString()}`
}

/**
 * Sends a place to someone: the phone's own share sheet where there is one,
 * otherwise the name and link are copied.
 */
export function Share({ place, className = 'btn', iconOnly = false }: { place: Place; className?: string; iconOnly?: boolean }) {
  const [copied, setCopied] = useState(false)
  const share = async () => {
    const url = shareUrl(place)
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
  return (
    <button className={className} onClick={share} aria-label={`Share ${place.name}`} title="Share">
      {iconOnly ? <Icon name={copied ? 'check' : 'share'} size={16} /> : copied ? 'Copied' : 'Share'}
    </button>
  )
}
