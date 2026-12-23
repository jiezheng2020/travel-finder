import { createContext } from 'react'
import { CITIES, cityOf } from './areas'
import type { Category, LatLng, Place } from './types'

/** Would you go back? Set in the note sheet, shown on cards and in the Notes view. */
export type Verdict = 'again' | 'skip'
export const VERDICT_LABEL: Record<Verdict, string> = { again: 'Go again', skip: 'Skip next time' }

/**
 * Your note on a place. Kept apart from the saved list, so taking the heart off
 * a place (say, one you didn't like) keeps what you wrote about it. Name and
 * location are copied in so the Notes view can show it without the saved copy.
 */
export interface PlaceNote {
  text?: string
  verdict?: Verdict
  /** Last edited, as YYYY-MM-DD */
  at: string
  name: string
  category: Category
  /** Missing for a place typed in by name on a city page */
  location?: LatLng
  address?: string
  /** City it was added under, for places outside the trip cities or typed in by name */
  city?: string
  /** 'stay' for a hotel or BnB, listed under Stays on the city page */
  kind?: 'stay'
  /** Link for a stay: booking page, Airbnb listing, hotel site */
  url?: string
  /** Your own photos, by id (see photos.ts) */
  photos?: string[]
}

/** What you learned about a city: what to do, what to avoid, and general tips. */
export interface CityNote {
  do?: string
  dont?: string
  tips?: string
  at?: string
  /** Your own photo for the city, by id (see photos.ts) */
  cover?: string
}
export const CITY_FIELDS: { key: 'do' | 'dont' | 'tips'; label: string; placeholder: string }[] = [
  { key: 'do', label: 'Do / go', placeholder: 'e.g. Tsukiji outer market early, before 9am' },
  { key: 'dont', label: "Don't / skip", placeholder: 'e.g. Takeshita St on a weekend afternoon' },
  { key: 'tips', label: 'Tips', placeholder: 'e.g. Suica works on every train and at konbini' },
]

export type PlaceNotes = Record<string, PlaceNote>
export type CityNotes = Record<string, CityNote>

export const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** "Dec 2026" */
export const monthLabel = (at?: string) =>
  at ? new Date(at + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) : ''

export const hasNote = (n?: PlaceNote) => !!n && (!!n.text || !!n.verdict || n.kind === 'stay' || !!n.photos?.length)
export const hasCityNote = (n?: CityNote) => !!n && (!!n.do || !!n.dont || !!n.tips)


/** A note for `p`, or none when both the text and the verdict are empty. */
export function makeNote(
  p: Place,
  text: string,
  verdict: Verdict | undefined,
  city?: string,
  kind?: 'stay',
  url?: string,
  photos?: string[],
): PlaceNote | undefined {
  const t = text.trim()
  // A stay is kept even with no note: its name is the point.
  if (!t && !verdict && kind !== 'stay' && !photos?.length) return undefined
  const n: PlaceNote = { at: today(), name: p.name, category: p.category }
  if (p.location) n.location = p.location
  if (t) n.text = t
  if (verdict) n.verdict = verdict
  if (p.address) n.address = p.address
  if (city) n.city = city
  if (kind) n.kind = kind
  if (photos?.length) n.photos = photos
  if (url?.trim()) n.url = /^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`
  return n
}

/** Places typed in by name (no Google place behind them) have ids starting with this. */
export const MANUAL = 'm:'
export const isManual = (id: string) => id.startsWith(MANUAL)
export const manualPlace = (name: string): Place => ({
  id: MANUAL + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
  name: name.trim(),
  category: 'food',
  address: '',
  location: undefined as unknown as LatLng,
})
export const mapsSearchUrl = (name: string, city: string) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name} ${city === 'Other' ? '' : city}`.trim())}`

/** Enough of a Place to show a noted place that is no longer saved. */
export const placeFromNote = (id: string, n: PlaceNote): Place => ({
  id,
  name: n.name,
  category: n.category,
  location: n.location as LatLng,
  address: n.address ?? '',
})

export const noteCity = (n: PlaceNote) => n.city ?? (n.location ? cityOf(n.location) : 'Other')

/**
 * Cities you've been to: any city you added or wrote about, and any city with
 * a place note. Trip cities first, then the rest in the order you added them.
 */
export function visitedCities(cityNotes: CityNotes, notes: PlaceNotes): string[] {
  const all = new Set([...Object.keys(cityNotes), ...Object.values(notes).filter(hasNote).map(noteCity)])
  const trip = (CITIES as readonly string[]).filter((c) => all.has(c))
  const rest = [...all].filter((c) => !trip.includes(c) && c !== 'Other')
  return [...trip, ...rest, ...(all.has('Other') ? ['Other'] : [])]
}

/** Lets any card open the note sheets and see whether a place has a note. */
export const NotesContext = createContext<{
  notes: PlaceNotes
  cityNotes: CityNotes
  /** `city`: the city page it was opened from, kept with the note. `kind`: 'stay' for a hotel or BnB. */
  openNote: (p: Place, city?: string, kind?: 'stay') => void
  openCity: (city: string) => void
  /** Signed-in account, for photos kept in the account */
  uid?: string
} | null>(null)

/** A place's note as one line of text for a shared page: "Go again · get the tsukemen". */
export const sharedNoteText = (n?: PlaceNote) =>
  n && hasNote(n) ? [n.verdict && VERDICT_LABEL[n.verdict], n.text].filter(Boolean).join(' · ') : undefined

/** "airbnb.com" from a full link, for showing a link short. */
export const shortHost = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}
