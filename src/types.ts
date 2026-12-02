export type Category = 'food' | 'shopping'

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
  mapsUrl?: string
  /** First photo only; kept for places saved before galleries existed */
  photoName?: string
  /** Up to 10 photo references, best first */
  photoNames?: string[]
  /** Google's one-line description, where it has one */
  summary?: string
  /** One visitor review, shown with its author as Google requires */
  review?: { text: string; author: string }
  /** Tabelog page the user pasted for this place, if any */
  tabelogUrl?: string
  note?: string
}

export type SearchMode = 'nearby' | 'area'
