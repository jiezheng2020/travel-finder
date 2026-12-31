import type { Category, LatLng, Place, Review } from './types'
import { toHours } from './hours'
import { bumpUsage, canUse, LimitError } from './usage'

const BASE = 'https://places.googleapis.com/v1'

const FIELDS = [
  'places.id',
  'places.displayName',
  'places.formattedAddress',
  'places.location',
  'places.rating',
  'places.userRatingCount',
  'places.priceLevel',
  'places.primaryTypeDisplayName',
  'places.currentOpeningHours.openNow',
  // Same price tier as openNow; lets "Open at" check any day and time.
  'places.regularOpeningHours.periods',
  'places.googleMapsUri',
  // These two move a search into Google's "Enterprise + Atmosphere" price tier.
  'places.editorialSummary',
  'places.reviews',
]

const TYPES: Record<Category, string[]> = {
  food: ['restaurant'],
  shopping: ['clothing_store', 'shoe_store'],
  cafe: ['cafe', 'coffee_shop', 'bakery', 'dessert_shop', 'ice_cream_shop', 'tea_house', 'confectionery', 'donut_shop'],
}

const PRICE: Record<string, number> = {
  PRICE_LEVEL_FREE: 0,
  PRICE_LEVEL_INEXPENSIVE: 1,
  PRICE_LEVEL_MODERATE: 2,
  PRICE_LEVEL_EXPENSIVE: 3,
  PRICE_LEVEL_VERY_EXPENSIVE: 4,
}

interface ApiPlace {
  id: string
  displayName?: { text: string }
  formattedAddress?: string
  location?: { latitude: number; longitude: number }
  rating?: number
  userRatingCount?: number
  priceLevel?: string
  primaryTypeDisplayName?: { text: string }
  currentOpeningHours?: { openNow?: boolean }
  regularOpeningHours?: { periods?: { open?: { day?: number; hour?: number; minute?: number }; close?: { day?: number; hour?: number; minute?: number } }[] }
  googleMapsUri?: string
  photos?: { name: string }[]
  editorialSummary?: { text?: string }
  reviews?: {
    text?: { text?: string }
    rating?: number
    relativePublishTimeDescription?: string
    authorAttribution?: { displayName?: string }
  }[]
}

export interface SearchOptions {
  apiKey: string
  category: Category
  /** Free text like "ramen" or "vintage". Optional. */
  keyword?: string
  /** Search around a point (GPS or an area's centre) */
  center?: LatLng
  radiusMeters?: number
  /** Search an area by name, e.g. "Shinjuku, Tokyo" */
  areaName?: string
  withPhotos?: boolean
  language?: string
}

/** Thrown when the key's daily or per-minute Google quota is used up. */
export class QuotaError extends Error {
  constructor() {
    super(
      "You've reached today's Google search limit. It resets at midnight Pacific time (late afternoon in Japan). Saved places, the map and Tabelog links still work.",
    )
    this.name = 'QuotaError'
  }
}

async function call(path: string, apiKey: string, fieldMask: string, body: unknown) {
  const kind = path.endsWith('searchNearby') ? 'nearby' : 'text'
  if (!canUse(kind)) throw new LimitError(kind)
  bumpUsage(kind)
  const res = await fetch(`${BASE}/${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey,
      'X-Goog-FieldMask': fieldMask,
    },
    body: JSON.stringify(body),
  })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) {
    if (res.status === 429 || json?.error?.status === 'RESOURCE_EXHAUSTED') throw new QuotaError()
    const msg = json?.error?.message || `Google Places error ${res.status}`
    throw new Error(msg)
  }
  return json as { places?: ApiPlace[]; nextPageToken?: string }
}

/** The first review with real text, trimmed to a couple of lines. */
function pickReview(reviews: ApiPlace['reviews']): Place['review'] {
  const r = reviews?.find((x) => (x.text?.text ?? '').trim().length > 20)
  if (!r?.text?.text) return undefined
  const text = r.text.text.replace(/\s+/g, ' ').trim()
  return {
    text: text.length > 170 ? `${text.slice(0, 167).trimEnd()}…` : text,
    author: r.authorAttribution?.displayName ?? 'Google user',
  }
}

/** Every review that has text, in full. */
function allReviews(reviews: ApiPlace['reviews']): Review[] {
  return (reviews ?? [])
    .filter((r) => (r.text?.text ?? '').trim().length > 0)
    .map((r) => ({
      text: r.text!.text!.trim(),
      author: r.authorAttribution?.displayName ?? 'Google user',
      rating: r.rating,
      when: r.relativePublishTimeDescription,
    }))
}

/**
 * Reviews for one place, for places whose reviews did not come with a search.
 * One Place Details request, counted with the other lookups.
 */
export async function fetchReviews(apiKey: string, placeId: string): Promise<Review[]> {
  if (!canUse('lookup')) throw new LimitError('lookup')
  bumpUsage('lookup')
  const res = await fetch(`${BASE}/places/${encodeURIComponent(placeId)}?languageCode=en`, {
    headers: { 'X-Goog-Api-Key': apiKey, 'X-Goog-FieldMask': 'reviews' },
  })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) {
    if (res.status === 429 || json?.error?.status === 'RESOURCE_EXHAUSTED') throw new QuotaError()
    throw new Error(json?.error?.message || `Google Places error ${res.status}`)
  }
  return allReviews((json as ApiPlace).reviews)
}

function toPlace(p: ApiPlace, category: Category): Place | null {
  if (!p.location) return null
  return {
    id: p.id,
    name: p.displayName?.text ?? 'Unnamed',
    address: p.formattedAddress ?? '',
    location: { lat: p.location.latitude, lng: p.location.longitude },
    category,
    rating: p.rating,
    ratingCount: p.userRatingCount,
    priceLevel: p.priceLevel ? PRICE[p.priceLevel] : undefined,
    typeLabel: p.primaryTypeDisplayName?.text,
    openNow: p.currentOpeningHours?.openNow,
    hours: toHours(p.regularOpeningHours?.periods),
    mapsUrl: p.googleMapsUri,
    photoName: p.photos?.[0]?.name,
    photoNames: p.photos?.slice(0, 10).map((x) => x.name),
    summary: p.editorialSummary?.text,
    review: pickReview(p.reviews),
    reviews: p.reviews ? allReviews(p.reviews) : undefined,
  }
}

/** Where to pick up when the user asks for more results. */
export interface MoreCursor {
  body: Record<string, unknown>
  token?: string
  /** Text Search serves at most 3 pages (60 places) per query. */
  pagesLeft: number
}

export interface SearchResult {
  places: Place[]
  more?: MoreCursor
}

/** `paged` adds the next-page token, which only Text Search responses have. */
const fieldMask = (withPhotos?: boolean, paged = true) =>
  [...FIELDS, ...(withPhotos === false ? [] : ['places.photos']), ...(paged ? ['nextPageToken'] : [])].join(',')

const convert = (raw: ApiPlace[] | undefined, category: Category) =>
  (raw ?? []).map((p) => toPlace(p, category)).filter((p): p is Place => p !== null)

/** Place types Google has had the longest, used if it rejects one of the newer ones above. */
const SAFE_TYPES: Partial<Record<Category, string[]>> = { cafe: ['cafe', 'bakery'] }

/** Categories whose full type list Google refused this session. */
const rejected = new Set<Category>()

const DEFAULT_QUERY: Record<Category, string> = {
  food: 'restaurants',
  shopping: 'clothing stores',
  cafe: 'cafes, bakeries and dessert shops',
}

function textBody(category: Category, textQuery: string, language: string): Record<string, unknown> {
  const body: Record<string, unknown> = { textQuery, pageSize: 20, languageCode: language, regionCode: 'JP' }
  // Text Search only accepts a single includedType. Cafés and sweets span several
  // types, so that search relies on its wording instead.
  if (category === 'food') body.includedType = 'restaurant'
  return body
}

export async function searchPlaces(o: SearchOptions): Promise<SearchResult> {
  const fields = fieldMask(o.withPhotos)
  const language = o.language ?? 'en'
  const radius = Math.min(o.radiusMeters ?? 1000, 50000)
  const circle = o.center
    ? { circle: { center: { latitude: o.center.lat, longitude: o.center.lng }, radius } }
    : undefined
  const keyword = o.keyword?.trim()

  if (!keyword && !o.areaName && circle && !canUse('nearby') && canUse('text')) {
    // Near-me allowance is used up but text searches remain: same spot, other request type.
    const body = textBody(o.category, DEFAULT_QUERY[o.category], language)
    body.locationRestriction = { rectangle: boundsAround(o.center!, radius) }
    const json = await call('places:searchText', o.apiKey, fields, body)
    return {
      places: convert(json.places, o.category),
      more: json.nextPageToken ? { body, token: json.nextPageToken, pagesLeft: 2 } : undefined,
    }
  }

  if (!keyword && !o.areaName && circle) {
    // Plain "what's around me": Nearby Search ranked by distance. It returns at
    // most 20 and cannot page, so "more" continues with a Text Search around
    // the same spot.
    const nearby = (types: string[]) =>
      call('places:searchNearby', o.apiKey, fieldMask(o.withPhotos, false), {
        includedTypes: types,
        maxResultCount: 20,
        rankPreference: 'DISTANCE',
        locationRestriction: circle,
        languageCode: language,
        regionCode: 'JP',
      })
    const safe = SAFE_TYPES[o.category]
    const json =
      safe && rejected.has(o.category)
        ? await nearby(safe)
        : await nearby(TYPES[o.category]).catch((e) => {
            // A type name Google does not accept fails the whole request (unbilled):
            // retry with the basics, and go straight to them for the rest of this session.
            if (!safe || e instanceof QuotaError || e instanceof LimitError) throw e
            rejected.add(o.category)
            return nearby(safe)
          })
    const body = textBody(o.category, DEFAULT_QUERY[o.category], language)
    body.locationRestriction = { rectangle: boundsAround(o.center!, radius) }
    const places = convert(json.places, o.category)
    return { places, more: places.length >= 20 ? { body, pagesLeft: 3 } : undefined }
  }

  // Keyword and/or area name: Text Search.
  const what = keyword || DEFAULT_QUERY[o.category]
  const body = textBody(o.category, o.areaName ? `${what} in ${o.areaName}` : what, language)
  if (circle) {
    if (o.areaName) body.locationBias = circle
    else {
      body.locationRestriction = { rectangle: boundsAround(o.center!, radius) }
      body.rankPreference = 'DISTANCE'
    }
  }
  const json = await call('places:searchText', o.apiKey, fields, body)
  return {
    places: convert(json.places, o.category),
    more: json.nextPageToken ? { body, token: json.nextPageToken, pagesLeft: 2 } : undefined,
  }
}

/** Fetch the next page for an earlier search. */
export async function searchMore(
  apiKey: string,
  cursor: MoreCursor,
  category: Category,
  withPhotos?: boolean,
): Promise<SearchResult> {
  const body = cursor.token ? { ...cursor.body, pageToken: cursor.token } : cursor.body
  const json = await call('places:searchText', apiKey, fieldMask(withPhotos), body)
  const pagesLeft = cursor.pagesLeft - 1
  return {
    places: convert(json.places, category),
    more:
      json.nextPageToken && pagesLeft > 0
        ? { body: cursor.body, token: json.nextPageToken, pagesLeft }
        : undefined,
  }
}

export interface Bounds {
  south: number
  west: number
  north: number
  east: number
}

/** Everything of one category inside the visible map (first 20 by relevance). */
export async function searchBounds(
  apiKey: string,
  category: Category,
  b: Bounds,
  withPhotos?: boolean,
): Promise<Place[]> {
  const body = textBody(category, DEFAULT_QUERY[category], 'en')
  body.locationRestriction = {
    rectangle: {
      low: { latitude: b.south, longitude: b.west },
      high: { latitude: b.north, longitude: b.east },
    },
  }
  const json = await call('places:searchText', apiKey, fieldMask(withPhotos), body)
  return convert(json.places, category)
}

/** Text Search restrictions must be rectangles. */
function boundsAround(c: LatLng, radius: number) {
  const dLat = radius / 111320
  const dLng = radius / (111320 * Math.cos((c.lat * Math.PI) / 180))
  return {
    low: { latitude: c.lat - dLat, longitude: c.lng - dLng },
    high: { latitude: c.lat + dLat, longitude: c.lng + dLng },
  }
}

/** Find one place by name, used when saving a pasted Tabelog link. */
export async function findPlaceByName(
  apiKey: string,
  name: string,
  category: Category,
  near?: LatLng,
): Promise<Place[]> {
  const body: Record<string, unknown> = {
    textQuery: name,
    pageSize: 5,
    languageCode: 'en',
    regionCode: 'JP',
  }
  if (near) {
    body.locationBias = {
      circle: { center: { latitude: near.lat, longitude: near.lng }, radius: 50000 },
    }
  }
  const json = await call('places:searchText', apiKey, FIELDS.join(','), body)
  return convert(json.places, category)
}

export function photoUrl(photoName: string, apiKey: string, width = 400): string {
  return `${BASE}/${photoName}/media?maxWidthPx=${width}&key=${encodeURIComponent(apiKey)}`
}

/**
 * A photo address that works without an API key, for putting in a shared link.
 * Google hands these out for a limited time, so a shared picture can stop loading later.
 */
export async function photoPublicUrl(photoName: string, apiKey: string, width = 400): Promise<string | undefined> {
  try {
    const res = await fetch(`${photoUrl(photoName, apiKey, width)}&skipHttpRedirect=true`, { signal: AbortSignal.timeout(5000) })
    if (!res.ok) return undefined
    return ((await res.json()) as { photoUri?: string }).photoUri
  } catch {
    return undefined
  }
}

/**
 * Google's photos of a place by name, e.g. a hotel or restaurant from a trip.
 * One Text Search request, asking only for the fields needed.
 */
export async function findPhotos(apiKey: string, query: string, near?: LatLng, max = 5): Promise<{ id: string; names: string[] }> {
  const body: Record<string, unknown> = { textQuery: query, pageSize: 1, languageCode: 'en' }
  if (near) body.locationBias = { circle: { center: { latitude: near.lat, longitude: near.lng }, radius: 50000 } }
  const json = await call('places:searchText', apiKey, 'places.id,places.photos', body)
  const p = json.places?.[0]
  return { id: p?.id ?? '', names: (p?.photos ?? []).slice(0, max).map((x) => x.name) }
}

/** Fresh photo references for a place: Google's references stop working after a while. */
export async function refreshPhotos(apiKey: string, placeId: string): Promise<string[]> {
  if (!canUse('lookup')) throw new LimitError('lookup')
  bumpUsage('lookup')
  const res = await fetch(`${BASE}/places/${encodeURIComponent(placeId)}`, {
    headers: { 'X-Goog-Api-Key': apiKey, 'X-Goog-FieldMask': 'photos' },
  })
  if (!res.ok) throw new Error(`Google Places error ${res.status}`)
  return (((await res.json()) as ApiPlace).photos ?? []).slice(0, 10).map((x) => x.name)
}

/** Where a city is, for putting it on the route map. One Text Search request. */
export async function findCity(apiKey: string, name: string): Promise<LatLng | undefined> {
  const json = await call('places:searchText', apiKey, 'places.location', { textQuery: name, pageSize: 1, languageCode: 'en' })
  const l = json.places?.[0]?.location
  return l && { lat: l.latitude, lng: l.longitude }
}
