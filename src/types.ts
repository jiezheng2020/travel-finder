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
  photoName?: string
  /** Tabelog page the user pasted for this place, if any */
  tabelogUrl?: string
  note?: string
}

export type SearchMode = 'nearby' | 'area'
