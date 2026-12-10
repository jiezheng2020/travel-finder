/** food = restaurants; cafe = cafés, bakeries and sweets; shopping = clothes */
export type Category = 'food' | 'cafe' | 'shopping'

export const CATEGORIES: Category[] = ['food', 'cafe', 'shopping']

export interface LatLng {
  lat: number
  lng: number
}

export interface Place {
  id: string
  name: string
  address: string
  location: LatLng
  category: Category
  rating?: number
  ratingCount?: number
  priceLevel?: number // 0-4
  typeLabel?: string
  openNow?: boolean
  /** Weekly opening hours: open, close, open, close… in minutes from Sunday 00:00 (see hours.ts) */
  hours?: number[]
  mapsUrl?: string
  /** First photo only; kept for places saved before galleries existed */
  photoName?: string
  /** Up to 10 photo references, best first */
  photoNames?: string[]
  /** Google's one-line description, where it has one */
  summary?: string
  /** One visitor review, shown with its author as Google requires */
  review?: { text: string; author: string }
  /** Up to five visitor reviews, as Google sent them with the search */
  reviews?: Review[]
  /** Tabelog page the user pasted for this place, if any */
  tabelogUrl?: string
  note?: string
}

export type SearchMode = 'nearby' | 'area'

export interface Review {
  text: string
  author: string
  /** Stars out of 5 */
  rating?: number
  /** For example "2 weeks ago" */
  when?: string
}
