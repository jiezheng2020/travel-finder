import { createContext } from 'react'
import { cityOf } from './areas'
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
  points?: Point[]
  /** Before topics there were pros, cons and tips; read with `pointsOf` and saved as points. */
  do?: string
  dont?: string
  tips?: string
  at?: string
  /** Your own photo for the city, by id (see photos.ts) */
  cover?: string
}

export const TOPICS = ['Apps', 'Stays', 'Food', 'Shopping', 'Areas', 'Transport', 'Planning', 'Other'] as const
export type Topic = (typeof TOPICS)[number]
/** One takeaway: worth it, one to avoid, or just good to know (no mark). */
export interface Point {
  topic: Topic
  mark?: 'good' | 'bad'
  text: string
}

export const TOPIC_HINT: Record<Topic, string> = {
  Apps: 'e.g. Amap for maps, Meituan for food',
  Food: 'e.g. book sushi counters a month ahead',
  Stays: 'e.g. hotels near a station beat Airbnbs',
  Areas: 'e.g. too crowded on weekend afternoons',
  Shopping: 'e.g. bring your passport for tax free',
  Transport: 'e.g. leave an hour for the airport train',
  Planning: 'e.g. three nights is enough',
  Other: 'e.g. carry some cash',
}

/** A point from outside the app, kept only if it is whole. */
export function cleanPoint(p: unknown): Point | undefined {
  const { topic, mark, text } = (p ?? {}) as Partial<Point>
  if (typeof text !== 'string' || !text.trim()) return undefined
  return {
    topic: TOPICS.find((t) => t === topic) ?? 'Other',
    ...(mark === 'good' || mark === 'bad' ? { mark } : {}),
    text: text.trim(),
  }
}

/** Every point in a note, older pros, cons and tips included. */
export function pointsOf(n?: CityNote): Point[] {
  const old = (text: string | undefined, mark?: 'good' | 'bad') =>
    typeof text === 'string' ? text.split('\n').map((l) => cleanPoint({ topic: 'Other', mark, text: l })) : []
  return [...(Array.isArray(n?.points) ? n.points.map(cleanPoint) : []), ...old(n?.do, 'good'), ...old(n?.dont, 'bad'), ...old(n?.tips)].filter((p) => !!p)
}

/** Points under their topics, in the order topics are listed. */
export const byTopic = (n?: CityNote) => {
  const all = pointsOf(n)
  return TOPICS.map((topic) => ({ topic, points: all.filter((p) => p.topic === topic) })).filter((g) => g.points.length)
}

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
export const hasCityNote = (n?: CityNote) => pointsOf(n).length > 0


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
