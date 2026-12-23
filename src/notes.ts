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
  location: LatLng
  address?: string
}

/** What you learned about a city: what to do, what to avoid, and general tips. */
export interface CityNote {
  do?: string
  dont?: string
  tips?: string
  at?: string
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

export const hasNote = (n?: PlaceNote) => !!n && (!!n.text || !!n.verdict)
export const hasCityNote = (n?: CityNote) => !!n && (!!n.do || !!n.dont || !!n.tips)

/** A note for `p`, or none when both the text and the verdict are empty. */
export function makeNote(p: Place, text: string, verdict: Verdict | undefined): PlaceNote | undefined {
  const t = text.trim()
  if (!t && !verdict) return undefined
  const n: PlaceNote = { at: today(), name: p.name, category: p.category, location: p.location }
  if (t) n.text = t
  if (verdict) n.verdict = verdict
  if (p.address) n.address = p.address
  return n
}

/** Enough of a Place to show a noted place that is no longer saved. */
export const placeFromNote = (id: string, n: PlaceNote): Place => ({
  id,
  name: n.name,
  category: n.category,
  location: n.location,
  address: n.address ?? '',
})

export const noteCity = (n: PlaceNote) => cityOf(n.location)

/** Lets any card open the note sheets and see whether a place has a note. */
export const NotesContext = createContext<{
  notes: PlaceNotes
  cityNotes: CityNotes
  openNote: (p: Place) => void
  openCity: (city: string) => void
} | null>(null)

/** A place's note as one line of text for a shared page: "Go again · get the tsukemen". */
export const sharedNoteText = (n?: PlaceNote) =>
  n && hasNote(n) ? [n.verdict && VERDICT_LABEL[n.verdict], n.text].filter(Boolean).join(' · ') : undefined
