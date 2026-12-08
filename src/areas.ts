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

/** Cities on the trip, in the order shown. */
export const CITIES = ['Tokyo', 'Osaka', 'Sapporo'] as const

/**
 * Quick picks, grouped by city. Any other area can be typed in.
 * `tabelog` is set only where the Tabelog area page has been checked by hand;
 * the rest fall back to a Tabelog keyword search for the Japanese name.
 */
export const AREAS: Area[] = [
  { name: 'Shinjuku', ja: '新宿', tabelog: 'tokyo/A1304/A130401', city: 'Tokyo', center: { lat: 35.6909, lng: 139.7003 } },
  { name: 'Shibuya', ja: '渋谷', tabelog: 'tokyo/A1303/A130301', city: 'Tokyo', center: { lat: 35.658, lng: 139.7016 } },
  { name: 'Ginza', ja: '銀座', tabelog: 'tokyo/A1301/A130101', city: 'Tokyo', center: { lat: 35.6717, lng: 139.765 } },
  { name: 'Harajuku', ja: '原宿', city: 'Tokyo', center: { lat: 35.6702, lng: 139.7027 } },
  { name: 'Omotesando', ja: '表参道', city: 'Tokyo', center: { lat: 35.6652, lng: 139.7123 } },
  { name: 'Asakusa', ja: '浅草', tabelog: 'tokyo/A1311/A131102', city: 'Tokyo', center: { lat: 35.7148, lng: 139.7967 } },
  { name: 'Ueno', ja: '上野', city: 'Tokyo', center: { lat: 35.7141, lng: 139.7774 } },
  { name: 'Akihabara', ja: '秋葉原', city: 'Tokyo', center: { lat: 35.6984, lng: 139.7731 } },
  { name: 'Ikebukuro', ja: '池袋', city: 'Tokyo', center: { lat: 35.7295, lng: 139.7109 } },
  { name: 'Roppongi', ja: '六本木', city: 'Tokyo', center: { lat: 35.6628, lng: 139.7314 } },
  { name: 'Tsukiji', ja: '築地', city: 'Tokyo', center: { lat: 35.6655, lng: 139.7707 } },
  { name: 'Ebisu', ja: '恵比寿', city: 'Tokyo', center: { lat: 35.6467, lng: 139.7101 } },
  { name: 'Nakameguro', ja: '中目黒', city: 'Tokyo', center: { lat: 35.6443, lng: 139.699 } },
  { name: 'Shimokitazawa', ja: '下北沢', city: 'Tokyo', center: { lat: 35.6613, lng: 139.6683 } },
  { name: 'Tokyo Station', ja: '東京駅', city: 'Tokyo', center: { lat: 35.6812, lng: 139.7671 } },
  { name: 'Namba', ja: '難波', city: 'Osaka', center: { lat: 34.6659, lng: 135.5013 } },
  { name: 'Dotonbori', ja: '道頓堀', city: 'Osaka', center: { lat: 34.6687, lng: 135.5019 } },
  { name: 'Umeda', ja: '梅田', tabelog: 'osaka/A2701/A270101', city: 'Osaka', center: { lat: 34.7025, lng: 135.4959 } },
  { name: 'Shinsaibashi', ja: '心斎橋', city: 'Osaka', center: { lat: 34.6748, lng: 135.5012 } },
  { name: 'Shinsekai', ja: '新世界', city: 'Osaka', center: { lat: 34.6525, lng: 135.5063 } },
  { name: 'Tenma', ja: '天満', city: 'Osaka', center: { lat: 34.7046, lng: 135.512 } },
  { name: 'Susukino', ja: 'すすきの', city: 'Sapporo', center: { lat: 43.0556, lng: 141.353 } },
  { name: 'Sapporo Station', ja: '札幌駅', city: 'Sapporo', center: { lat: 43.0687, lng: 141.3508 } },
  { name: 'Odori', ja: '大通', city: 'Sapporo', center: { lat: 43.0608, lng: 141.3545 } },
  { name: 'Tanukikoji', ja: '狸小路', city: 'Sapporo', center: { lat: 43.0572, lng: 141.352 } },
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
  coffee: 'コーヒー',
  bakery: 'パン',
  dessert: 'スイーツ',
  matcha: '抹茶',
  parfait: 'パフェ',
  pancakes: 'パンケーキ',
  kakigori: 'かき氷',
  kissaten: '喫茶店',
  soba: 'そば',
  tempura: '天ぷら',
  curry: 'カレー',
}

/** City a place belongs to: that of the nearest quick-pick area, if it is within about 40 km. */
export function cityOf(loc: LatLng): string {
  let best: Area | undefined
  let bestD = Infinity
  for (const a of AREAS) {
    const d = Math.hypot(a.center.lat - loc.lat, (a.center.lng - loc.lng) * Math.cos((loc.lat * Math.PI) / 180))
    if (d < bestD) {
      bestD = d
      best = a
    }
  }
  return best && bestD < 0.36 ? best.city : 'Other'
}
