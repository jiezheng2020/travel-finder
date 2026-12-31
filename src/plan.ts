import { createContext } from 'react'
import { tabelogEnglish, tabelogPref } from './links'
import { CITIES, cityOf } from './areas'
import { sharedNoteText, type PlaceNotes } from './notes'
import type { Category, Place } from './types'

/** Meals of the day, plus `alt` for the day's list of alternatives. */
export type Slot = 'breakfast' | 'lunch' | 'dinner' | 'alt'
export const MEALS: Slot[] = ['breakfast', 'lunch', 'dinner']
/** Plans made while there was a Snack slot keep those places as alternatives. */
export const slotOf = (s: string): Slot => ((SLOTS as string[]).includes(s) ? (s as Slot) : 'alt')
export const SLOTS: Slot[] = [...MEALS, 'alt']
export const SLOT_LABEL: Record<Slot, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  alt: 'Alternatives',
}

export interface PlanItem {
  id: string
  slot: Slot
  /** A table is booked */
  reserved?: boolean
  /** Booking time, 24-hour "HH:MM" */
  time?: string
}

/** "19:30" as "7:30 PM". */
export function timeLabel(t: string | undefined): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t ?? '')
  if (!m) return ''
  const h = Number(m[1])
  return `${h % 12 || 12}:${m[2]} ${h < 12 ? 'AM' : 'PM'}`
}
export const reservedLabel = (time?: string) => (timeLabel(time) ? `Reserved ${timeLabel(time)}` : 'Reserved')

export interface PlanDay {
  city?: string
  /** Saved places (by id) and where in the day they sit */
  items: PlanItem[]
}

/** Trip plan: dates as YYYY-MM-DD, and what is pencilled in for each day. */
export interface Plan {
  start: string
  end: string
  days: Record<string, PlanDay>
}

export const EMPTY_PLAN: Plan = { start: '', end: '', days: {} }

const parse = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}
const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Every date of the trip, in order. Capped so a typo can't produce years of days. */
export function tripDays(plan: Plan): string[] {
  if (!plan.start || !plan.end || plan.end < plan.start) return []
  const out: string[] = []
  for (let d = parse(plan.start); out.length < 45 && iso(d) <= plan.end; d.setDate(d.getDate() + 1)) out.push(iso(d))
  return out
}

export const dayLabel = (date: string, long = false) =>
  parse(date).toLocaleDateString('en-US', { weekday: long ? 'long' : 'short', month: 'short', day: 'numeric' })

export function addToDay(plan: Plan, date: string, id: string, slot: Slot, city?: string): Plan {
  const day = plan.days[date] ?? { items: [] }
  return {
    ...plan,
    days: {
      ...plan.days,
      [date]: {
        ...day,
        // The first place put on a day says which city that day is in.
        city: day.city ?? city,
        // Moving a place between slots keeps its reservation.
        items: [...day.items.filter((i) => i.id !== id), { ...day.items.find((i) => i.id === id), id, slot }],
      },
    },
  }
}

export function setReservation(plan: Plan, date: string, id: string, reserved: boolean, time?: string): Plan {
  const day = plan.days[date]
  if (!day) return plan
  const items = day.items.map((i) => (i.id === id ? { id: i.id, slot: i.slot, ...(reserved ? { reserved: true, ...(time ? { time } : {}) } : {}) } : i))
  return { ...plan, days: { ...plan.days, [date]: { ...day, items } } }
}

export function removeFromDay(plan: Plan, date: string, id: string): Plan {
  const day = plan.days[date]
  if (!day) return plan
  return { ...plan, days: { ...plan.days, [date]: { ...day, items: day.items.filter((i) => i.id !== id) } } }
}

/** Days (within the trip) a place is on. */
export function daysOf(plan: Plan, id: string): { date: string; slot: Slot }[] {
  return tripDays(plan).flatMap((date) =>
    (plan.days[date]?.items ?? []).filter((i) => i.id === id).map((i) => ({ date, slot: slotOf(i.slot) })),
  )
}

/** Lets any place card open the "Add to day" sheet. */
export const PlanContext = createContext<{ plan: Plan; openAdd: (p: Place) => void } | null>(null)

// ---- Read-only sharing -------------------------------------------------
// The whole shared plan travels inside the link itself, so whoever opens it
// needs no account, no API key and no server.

export interface SharedItem {
  /** slot (plans only) */ s?: Slot
  /** category (lists only) */ k?: Category
  /** name */ n: string
  /** address */ a?: string
  /** Google place id */ i: string
  /** Tabelog page, when one was linked */ t?: string
  /** Japanese name, for a Tabelog search */ j?: string
  /** note */ o?: string
  /** Tabelog region, for the search */ r?: string
  /** Google rating */ g?: number
  /** reserved: the booking time as "HH:MM", or "" when no time was given */ b?: string
  /** kind of place, e.g. "Ramen restaurant" */ y?: string
  /** pictures: Google photo addresses that need no key (shortened). One string in older links. */ p?: string | string[]
}
export interface SharedPlan {
  v: 1
  /** Title, for a shared list of saved places. Plans have none. */
  t?: string
  /** Groups: the days of a plan (`date`), or the cities of a list (`label`). */
  d: { date?: string; label?: string; city?: string; items: SharedItem[] }[]
}

const PHOTO_HOST = 'https://lh3.googleusercontent.com/'
export const sharedPhotos = (p: string | string[] | undefined) =>
  (p === undefined ? [] : Array.isArray(p) ? p : [p]).map((u) => (u.startsWith('http') ? u : PHOTO_HOST + u))

function sharedItem(
  p: Place,
  jaNames: Record<string, string>,
  photos: Record<string, string[]>,
  notes?: PlaceNotes,
): SharedItem {
  const item: SharedItem = { n: p.name, i: p.id }
  if (p.address) item.a = p.address
  if (p.category !== 'shopping') {
    if (p.tabelogUrl) item.t = tabelogEnglish(p.tabelogUrl)
    else {
      if (jaNames[p.id]) item.j = jaNames[p.id]
      const pref = tabelogPref(p.address)
      if (pref) item.r = pref
    }
  }
  // Your notes go in the link only when you choose to include them.
  const note = notes && sharedNoteText(notes[p.id])
  if (note) item.o = note
  if (p.rating !== undefined) item.g = p.rating
  if (p.typeLabel) item.y = p.typeLabel
  const pics = photos[p.id]
  if (pics?.length) item.p = pics.map((u) => (u.startsWith(PHOTO_HOST) ? u.slice(PHOTO_HOST.length) : u))
  return item
}

export function toShared(
  plan: Plan,
  dates: string[],
  saved: Place[],
  jaNames: Record<string, string>,
  photos: Record<string, string[]> = {},
  notes?: PlaceNotes,
): SharedPlan {
  const byId = new Map(saved.map((p) => [p.id, p]))
  return {
    v: 1,
    d: dates.flatMap((date) => {
      const day = plan.days[date]
      const items = (day?.items ?? []).flatMap((it) => {
        const p = byId.get(it.id)
        if (!p) return []
        const item = sharedItem(p, jaNames, photos, notes)
        item.s = slotOf(it.slot)
        if (it.reserved) item.b = it.time ?? ''
        return [item]
      })
      // Days with nothing on them are left out of the link.
      return items.length ? [{ date, city: day?.city, items }] : []
    }),
  }
}

/** A list of saved places to share, grouped by city in trip order. */
export function toSharedList(
  places: Place[],
  title: string,
  jaNames: Record<string, string>,
  photos: Record<string, string[]> = {},
  notes?: PlaceNotes,
): SharedPlan {
  return {
    v: 1,
    t: title,
    d: [...CITIES, 'Other'].flatMap((city) => {
      const items = places
        .filter((p) => cityOf(p.location) === city)
        .map((p) => ({ ...sharedItem(p, jaNames, photos, notes), k: p.category }))
      return items.length ? [{ label: city, items }] : []
    }),
  }
}

const b64 = (bytes: Uint8Array) => {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
const unb64 = (s: string) => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(bin, (c) => c.charCodeAt(0))
}
async function pipe(bytes: Uint8Array, stream: TransformStream<Uint8Array, Uint8Array>) {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream)
  return new Uint8Array(await new Response(out).arrayBuffer())
}

/** Any data as link-safe text. `1.` = compressed, `0.` = plain, for phones without CompressionStream. */
export async function packLink(data: unknown): Promise<string> {
  const raw = new TextEncoder().encode(JSON.stringify(data))
  try {
    return '1.' + b64(await pipe(raw, new CompressionStream('deflate-raw') as TransformStream<Uint8Array, Uint8Array>))
  } catch {
    return '0.' + b64(raw)
  }
}

export async function unpackLink(code: string): Promise<unknown> {
  const bytes = unb64(code.slice(2))
  const raw = code.startsWith('1.')
    ? await pipe(bytes, new DecompressionStream('deflate-raw') as TransformStream<Uint8Array, Uint8Array>)
    : bytes
  return JSON.parse(new TextDecoder().decode(raw))
}

export const encodeShared = (data: SharedPlan): Promise<string> => packLink(data)

export async function decodeShared(code: string): Promise<SharedPlan> {
  const data = (await unpackLink(code)) as SharedPlan
  if (data?.v !== 1 || !Array.isArray(data.d)) throw new Error('bad plan')
  return data
}

export const SHARE_HASH = '#plan='
export const shareLink = (code: string) => `${location.origin}${location.pathname}${SHARE_HASH}${code}`
