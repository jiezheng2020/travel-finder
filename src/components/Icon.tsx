import type { ReactNode } from 'react'

export type IconName = 'food' | 'shop' | 'map' | 'heart' | 'gear' | 'key' | 'close' | 'pin' | 'undo' | 'dots' | 'cup' | 'share' | 'check' | 'calendar' | 'plus' | 'note'

const PATHS: Record<IconName, ReactNode> = {
  // Bowl with chopsticks
  food: (
    <>
      <path d="M3 11h18a9 9 0 0 1-18 0Z" />
      <path d="M8.5 20h7" />
      <path d="M9 8 20 3M12 8l8-1.5" />
    </>
  ),
  // Coffee cup with steam
  cup: (
    <>
      <path d="M5 10h11v4a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5v-4Z" />
      <path d="M16 11h1.5a2.5 2.5 0 0 1 0 5H16" />
      <path d="M8.5 6.5c0-1 1-1.2 1-2.2M12.5 6.5c0-1 1-1.2 1-2.2" />
    </>
  ),
  // Arrow leaving a tray
  share: (
    <>
      <path d="M12 15V4M8 8l4-4 4 4" />
      <path d="M5 12v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />
    </>
  ),
  check: <path d="m5 12 5 5 9-10" />,
  calendar: (
    <>
      <rect x="4" y="5.5" width="16" height="14.5" rx="2" />
      <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  // Page with a pencil line
  note: (
    <>
      <path d="M6.5 3.5h7.5l4 4v12.5a.5.5 0 0 1-.5.5h-11a.5.5 0 0 1-.5-.5V4a.5.5 0 0 1 .5-.5Z" />
      <path d="M14 3.5V8h4M9 12.5h6M9 16h4" />
    </>
  ),
  // Clothes hanger
  shop: (
    <>
      <path d="M12 9V7.6a2.2 2.2 0 1 0-2.2-2.2" />
      <path d="M12 9 3.6 15.2A1 1 0 0 0 4.2 17h15.6a1 1 0 0 0 .6-1.8L12 9Z" />
    </>
  ),
  // Folded map
  map: (
    <>
      <path d="m3 6 6-2 6 2 6-2v14l-6 2-6-2-6 2V6Z" />
      <path d="M9 4v14M15 6v14" />
    </>
  ),
  heart: <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" />,
  gear: (
    <>
      <circle cx="12" cy="12" r="2.5" />
      <circle cx="12" cy="12" r="6.5" />
      <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" />
    </>
  ),
  key: (
    <>
      <circle cx="8" cy="15" r="4" />
      <path d="m11 12 9-9M16 7l3 3" />
    </>
  ),
  pin: (
    <>
      <path d="M12 21s-6-6-6-11a6 6 0 0 1 12 0c0 5-6 11-6 11Z" />
      <circle cx="12" cy="10" r="2" />
    </>
  ),
  undo: (
    <>
      <path d="M4 9h10a5 5 0 0 1 0 10H8" />
      <path d="m8 5-4 4 4 4" />
    </>
  ),
  dots: (
    <>
      <circle cx="5" cy="12" r="1.4" fill="currentColor" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" />
      <circle cx="19" cy="12" r="1.4" fill="currentColor" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6 6 18" />,
}

export function Icon({ name, size = 22, filled = false }: { name: IconName; size?: number; filled?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {PATHS[name]}
    </svg>
  )
}
