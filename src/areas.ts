import type { LatLng } from './types'

export interface Area {
  name: string
  city: string
  /** Japanese name, used when searching on Tabelog */
  ja: string
  /** Path of Tabelog's own page for this area, once confirmed to be right */
  tabelog?: string
  center: LatLng
}

/** Quick picks. Any other area can be typed in. */
export const AREAS: Area[] = [
  { name: 'Shinjuku', ja: '新宿', tabelog: 'tokyo/A1304/A130401', city: 'Tokyo', center: { lat: 35.6909, lng: 139.7003 } },
  { name: 'Shibuya', ja: '渋谷', city: 'Tokyo', center: { lat: 35.658, lng: 139.7016 } },
  { name: 'Harajuku', ja: '原宿', city: 'Tokyo', center: { lat: 35.6702, lng: 139.7027 } },
  { name: 'Ginza', ja: '銀座', city: 'Tokyo', center: { lat: 35.6717, lng: 139.765 } },
  { name: 'Shimokitazawa', ja: '下北沢', city: 'Tokyo', center: { lat: 35.6613, lng: 139.6683 } },
  { name: 'Asakusa', ja: '浅草', city: 'Tokyo', center: { lat: 35.7148, lng: 139.7967 } },
  { name: 'Ikebukuro', ja: '池袋', city: 'Tokyo', center: { lat: 35.7295, lng: 139.7109 } },
  { name: 'Ueno', ja: '上野', city: 'Tokyo', center: { lat: 35.7141, lng: 139.7774 } },
  { name: 'Roppongi', ja: '六本木', city: 'Tokyo', center: { lat: 35.6628, lng: 139.7314 } },
  { name: 'Umeda', ja: '梅田', city: 'Osaka', center: { lat: 34.7025, lng: 135.4959 } },
  { name: 'Namba', ja: '難波', city: 'Osaka', center: { lat: 34.6659, lng: 135.5013 } },
  { name: 'Shinsaibashi', ja: '心斎橋', city: 'Osaka', center: { lat: 34.6748, lng: 135.5012 } },
  { name: 'Gion', ja: '祇園', city: 'Kyoto', center: { lat: 35.0037, lng: 135.7788 } },
  { name: 'Kyoto Station', ja: '京都駅', city: 'Kyoto', center: { lat: 34.9858, lng: 135.7588 } },
]

/** Japanese for the quick food filters, so Tabelog searches match. */
export const FOOD_JA: Record<string, string> = {
  ramen: 'ラーメン',
  sushi: '寿司',
  yakiniku: '焼肉',
  izakaya: '居酒屋',
  tonkatsu: 'とんかつ',
  udon: 'うどん',
  yakitori: '焼き鳥',
  okonomiyaki: 'お好み焼き',
  cafe: 'カフェ',
  soba: 'そば',
  tempura: '天ぷら',
  curry: 'カレー',
}
