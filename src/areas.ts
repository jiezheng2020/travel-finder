import type { LatLng } from './types'

export interface Area {
  name: string
  city: string
  center: LatLng
}

/** Quick picks. Any other area can be typed in. */
export const AREAS: Area[] = [
  { name: 'Shinjuku', city: 'Tokyo', center: { lat: 35.6909, lng: 139.7003 } },
  { name: 'Shibuya', city: 'Tokyo', center: { lat: 35.658, lng: 139.7016 } },
  { name: 'Harajuku', city: 'Tokyo', center: { lat: 35.6702, lng: 139.7027 } },
  { name: 'Ginza', city: 'Tokyo', center: { lat: 35.6717, lng: 139.765 } },
  { name: 'Shimokitazawa', city: 'Tokyo', center: { lat: 35.6613, lng: 139.6683 } },
  { name: 'Asakusa', city: 'Tokyo', center: { lat: 35.7148, lng: 139.7967 } },
  { name: 'Ikebukuro', city: 'Tokyo', center: { lat: 35.7295, lng: 139.7109 } },
  { name: 'Ueno', city: 'Tokyo', center: { lat: 35.7141, lng: 139.7774 } },
  { name: 'Roppongi', city: 'Tokyo', center: { lat: 35.6628, lng: 139.7314 } },
  { name: 'Umeda', city: 'Osaka', center: { lat: 34.7025, lng: 135.4959 } },
  { name: 'Namba', city: 'Osaka', center: { lat: 34.6659, lng: 135.5013 } },
  { name: 'Shinsaibashi', city: 'Osaka', center: { lat: 34.6748, lng: 135.5012 } },
  { name: 'Gion', city: 'Kyoto', center: { lat: 35.0037, lng: 135.7788 } },
  { name: 'Kyoto Station', city: 'Kyoto', center: { lat: 34.9858, lng: 135.7588 } },
]
