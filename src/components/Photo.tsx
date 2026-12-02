import { useState } from 'react'
import { photoUrl } from '../places'
import { bumpUsage, canUse } from '../usage'

/**
 * Each photo is a separately billed Google request, so by default a photo is
 * only fetched when the user asks for it. Photos already opened this session
 * stay open (the browser has them cached).
 */
const KEY = 'photosShown'
const shown = new Set<string>(
  (() => {
    try {
      return JSON.parse(sessionStorage.getItem(KEY) || '[]') as string[]
    } catch {
      return []
    }
  })(),
)
function markShown(id: string) {
  if (shown.has(id)) return
  shown.add(id)
  bumpUsage('photo')
  try {
    sessionStorage.setItem(KEY, JSON.stringify([...shown]))
  } catch {
    /* fine */
  }
}

export function Photo({
  placeId,
  photoName,
  apiKey,
  auto,
}: {
  placeId: string
  photoName: string
  apiKey: string
  auto?: boolean
}) {
  const [open, setOpen] = useState(shown.has(placeId))
  const [failed, setFailed] = useState(false)
  const allowed = canUse('photo')
  if (failed) return null

  if (!open && auto && allowed) {
    markShown(placeId)
    setOpen(true)
  }
  if (!open) {
    if (!allowed) return null
    return (
      <button
        className="photo-tap"
        onClick={() => {
          markShown(placeId)
          setOpen(true)
        }}
      >
        📷 Show photo
      </button>
    )
  }
  return (
    <img
      className="card-photo"
      src={photoUrl(photoName, apiKey)}
      alt=""
      loading="lazy"
      // Out of quota or a removed photo: drop the frame instead of a broken image.
      onError={() => setFailed(true)}
    />
  )
}
