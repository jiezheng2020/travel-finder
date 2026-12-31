import type { CityNote } from './notes'
import type { LatLng } from './types'
import { packLink, unpackLink } from './plan'

/**
 * Trips you took: a route of cities, how you got from one to the next, and in
 * each city where you stayed, what you ate and what you did.
 */
export type Mode = 'plane' | 'train' | 'bus' | 'car' | 'ferry' | 'walk'
export const MODES: Mode[] = ['plane', 'train', 'bus', 'car', 'ferry', 'walk']
export const MODE_LABEL: Record<Mode, string> = {
  plane: 'Flight',
  train: 'Train',
  bus: 'Bus',
  car: 'Car',
  ferry: 'Ferry',
  walk: 'Walk',
}

/** How you got to a city from the one before it. */
export interface Leg {
  mode?: Mode
  /** Flight or train, e.g. "JAL511" */
  name?: string
  /** e.g. "HND" and "CTS" */
  from?: string
  to?: string
  /** Local times, "HH:MM" */
  dep?: string
  arr?: string
  /** Travel time in minutes. Kept apart from the clock times because of time zones. */
  mins?: number
  note?: string
}

/** A Google place and references to its photos. */
export interface Shots {
  id: string
  names: string[]
}

export type ItemKind = 'stay' | 'food' | 'do'
export const KINDS: ItemKind[] = ['stay', 'food', 'do']

export type Tag = 'loved' | 'fine' | 'skip'
export const TAGS: Tag[] = ['loved', 'fine', 'skip']
export const TAG_LABEL: Record<Tag, string> = { loved: 'Loved', fine: 'Fine', skip: 'Skip' }

/** A stay, a meal or something you did, with your review. */
export interface TripItem {
  id: string
  kind: ItemKind
  name: string
  /** YYYY-MM-DD; check-in day for a stay */
  date?: string
  /** Check-out day, for a stay */
  to?: string
  /** "HH:MM" */
  time?: string
  url?: string
  tag?: Tag
  note?: string
  /** Your own photos, by id (see photos.ts) */
  photos?: string[]
  /** Matching Google place and its photos. An empty id means: looked, or don't look. */
  g?: Shots
  /** Show Google's photos of this instead of the name, e.g. the neighbourhood of an Airbnb */
  photoOf?: string
  /** Example entry, there to show the layout until it is replaced */
  example?: boolean
}

export interface Stop {
  id: string
  city: string
  /** Only when it isn't one of the known cities, or was changed */
  country?: string
  /** Missing when the city could not be placed on the map */
  loc?: LatLng
  from: string
  to: string
  leg?: Leg
  /** Google's photos of the city: its cover, and for places with no photo of their own */
  g?: Shots
  items: TripItem[]
}

export interface Trip {
  id: string
  title: string
  stops: Stop[]
  /** Pros, cons and tips for a whole country, by its name */
  countries?: Record<string, CityNote>
}
export type Trips = Record<string, Trip>

export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7)

const utc = (d: string) => Date.parse(d + 'T00:00:00Z')
export const nights = (from?: string, to?: string) => (from && to ? Math.max(0, Math.round((utc(to) - utc(from)) / 86400000)) : 0)

const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Date(utc(d)).toLocaleDateString('en-US', { ...o, timeZone: 'UTC' })
export const shortDate = (d: string) => fmt(d, { month: 'short', day: 'numeric' })
/** "Dec 9 – 14", or "Dec 30 – Jan 2" */
export function dateRange(from?: string, to?: string): string {
  if (!from) return ''
  if (!to || to === from) return shortDate(from)
  return `${shortDate(from)} – ${from.slice(0, 7) === to.slice(0, 7) ? Number(to.slice(8)) : shortDate(to)}`
}

/** 95 as "1h 35m" */
export function duration(m?: number): string {
  if (!m) return ''
  const h = Math.floor(m / 60)
  return [h && `${h}h`, m % 60 && `${m % 60}m`].filter(Boolean).join(' ')
}

/** Cities in the order you were there. */
export const sortStops = (s: Stop[]) => [...s].sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to))
const itemKey = (i: TripItem) => `${i.date ?? '9'} ${i.time ?? '~'}`
export const sortItems = (s: TripItem[]) => [...s].sort((a, b) => itemKey(a).localeCompare(itemKey(b)))

/** A place you only set off from or left for: no nights there and nothing recorded. */
const passing = (s: Stop) => nights(s.from, s.to) === 0 && s.items.length === 0
/** The first or last city, when it is only where the trip came from or went on to. */
export const isEnd = (stops: Stop[], i: number) => stops.length > 1 && (i === 0 || i === stops.length - 1) && passing(stops[i])

/** One of your own photos, or one of Google's (`n` is its place in that list). */
export type Pic = { own: string } | { place: string; name: string; n: number }

/**
 * Pictures for a place: your own, else Google's, else one of the city.
 * Places that share a Google listing (a hotel and its dinner) start at different photos.
 */
export function picsOf(i: TripItem, stop: Stop, max = 2): Pic[] {
  if (i.photos?.length) return i.photos.map((own) => ({ own }))
  if (i.example) return []
  const real = (x: TripItem) => !!x.g?.names.length
  const before = stop.items.slice(0, Math.max(0, stop.items.findIndex((x) => x.id === i.id)))
  const from = real(i) ? i.g! : stop.g
  if (!from?.names.length) return []
  // The city's first photo is already its cover.
  const skip = real(i) ? before.filter((x) => x.g?.id === i.g!.id).length : 1 + before.filter((x) => !x.example && !x.photos?.length && !real(x)).length
  const count = real(i) ? Math.min(max, from.names.length) : 1
  return Array.from({ length: count }, (_, k) => {
    const n = (skip + k) % from.names.length
    return { place: from.id, name: from.names[n], n }
  })
}

/** Says so when the picture is of the area and not of the place itself. */
export const picCaption = (i: TripItem, stop: Stop) =>
  i.photos?.length || i.example ? '' : i.g?.names.length ? (i.photoOf ? `Photo of ${i.photoOf}` : '') : stop.g?.names.length ? `Photo of ${stop.city}` : ''

export function tripFacts(t: Trip) {
  const real = t.stops.filter((_, i) => !isEnd(t.stops, i))
  const flights = t.stops.filter((s) => s.leg?.mode === 'plane').length
  const from = t.stops[0]?.from
  const to = t.stops.reduce((m, s) => (s.to > m ? s.to : m), '')
  const n = real.reduce((sum, s) => sum + nights(s.from, s.to), 0)
  return { from, to, cities: new Set(real.map((s) => s.city)).size, nights: n, flights }
}

export const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`

/** Full address for a link typed or pasted without its https://. Anything that isn't a web address is dropped. */
export function cleanUrl(s: string): string | undefined {
  const t = s.trim()
  if (!t) return undefined
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`)
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : undefined
  } catch {
    return undefined
  }
}

/** Common cities by country, so adding one needs no lookup. */
const KNOWN: Record<string, Record<string, [number, number]>> = {
  Japan: {
    tokyo: [35.68, 139.76], osaka: [34.69, 135.5], kyoto: [35.01, 135.77], sapporo: [43.06, 141.35], kitayuzawa: [42.61, 140.96],
    nara: [34.69, 135.8], kobe: [34.69, 135.2], hiroshima: [34.39, 132.46], fukuoka: [33.59, 130.4], nagoya: [35.18, 136.91],
    yokohama: [35.44, 139.64], hakone: [35.23, 139.11], nikko: [36.75, 139.6], kanazawa: [36.56, 136.65], takayama: [36.15, 137.25],
    sendai: [38.27, 140.87], hakodate: [41.77, 140.73], otaru: [43.19, 140.99], niseko: [42.8, 140.69], naha: [26.21, 127.68],
  },
  'Hong Kong': {
    'hong kong': [22.3, 114.17],
  },
  Macau: {
    macau: [22.19, 113.54],
  },
  China: {
    shenzhen: [22.54, 114.06], guangzhou: [23.13, 113.26], chongqing: [29.56, 106.55], chengdu: [30.57, 104.07], shanghai: [31.23, 121.47],
    beijing: [39.9, 116.4], hangzhou: [30.27, 120.16], suzhou: [31.3, 120.59], nanjing: [32.06, 118.8], "xi'an": [34.34, 108.94],
    guilin: [25.27, 110.29], zhangjiajie: [29.12, 110.48], wuhan: [30.59, 114.31],
  },
  Taiwan: {
    taipei: [25.03, 121.57],
  },
  'South Korea': {
    seoul: [37.57, 126.98], busan: [35.18, 129.08],
  },
  Thailand: {
    bangkok: [13.76, 100.5], 'chiang mai': [18.79, 98.98],
  },
  Singapore: {
    singapore: [1.35, 103.82],
  },
  Vietnam: {
    hanoi: [21.03, 105.85], 'ho chi minh city': [10.82, 106.63],
  },
  Malaysia: {
    'kuala lumpur': [3.14, 101.69],
  },
  Philippines: {
    manila: [14.6, 120.98],
  },
}
export function knownCity(name: string): { loc: LatLng; country: string } | undefined {
  const key = name.trim().toLowerCase()
  for (const [country, cities] of Object.entries(KNOWN)) {
    const k = Object.hasOwn(cities, key) ? cities[key] : undefined
    if (k) return { loc: { lat: k[0], lng: k[1] }, country }
  }
  return undefined
}
export const countryOf = (s: Stop) => s.country ?? knownCity(s.city)?.country

/** Countries you spent time in, in trip order. */
export const countriesOf = (t: Trip) => [
  ...new Set([...t.stops.filter((_, i) => !isEnd(t.stops, i)).flatMap((s) => countryOf(s) ?? []), ...Object.keys(t.countries ?? {})]),
]

// ---- Adding a trip from a link -----------------------------------------
// The whole trip travels in the link, after the #, so it is never sent to a server.

export const TRIP_HASH = '#trip='
export const encodeTrip = (t: Trip) => packLink({ v: 1, trip: t })

/** Read a trip from a pasted link or from the address bar. */
export async function decodeTrip(text: string): Promise<Trip> {
  const code = text.trim().replace(/^.*#trip(=|%3D)/is, '')
  const data = (await unpackLink(code)) as { v?: number; trip?: Trip }
  const t = data?.trip
  if (data?.v !== 1 || typeof t?.id !== 'string' || typeof t.title !== 'string' || !Array.isArray(t.stops)) throw new Error('bad trip')
  if (!t.stops.every((s) => typeof s.id === 'string' && typeof s.city === 'string' && typeof s.from === 'string' && typeof s.to === 'string' && Array.isArray(s.items)))
    throw new Error('bad trip')
  return {
    ...t,
    stops: t.stops.map((s) => ({ ...s, items: s.items.map((i) => ({ ...i, url: i.url ? cleanUrl(i.url) : undefined })) })),
  }
}

/** Add a trip from a link. Cities already there keep every edit; only new ones are added. */
export function mergeTrip(all: Trips, t: Trip): { trips: Trips; added: number } {
  const have = all[t.id]
  if (!have) return { trips: { ...all, [t.id]: t }, added: t.stops.length }
  const ids = new Set(have.stops.map((s) => s.id))
  const fresh = t.stops.filter((s) => !ids.has(s.id))
  return { trips: { ...all, [t.id]: { ...have, stops: sortStops([...have.stops, ...fresh]) } }, added: fresh.length }
}
