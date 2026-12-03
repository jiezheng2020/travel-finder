import { useSyncExternalStore } from 'react'

/** Which maps app the Directions buttons open; 'ask' shows a choice each time. */
export type MapsApp = 'ask' | 'apple' | 'google'

const KEY = 'mapsApp'
const listeners = new Set<() => void>()

export function getMapsApp(): MapsApp {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'apple' || v === 'google' ? v : 'ask'
  } catch {
    return 'ask'
  }
}

export function setMapsApp(v: MapsApp) {
  try {
    localStorage.setItem(KEY, v)
  } catch {
    /* blocked storage: the choice lasts until the app closes */
  }
  listeners.forEach((f) => f())
}

export function useMapsApp(): MapsApp {
  return useSyncExternalStore((f) => {
    listeners.add(f)
    return () => listeners.delete(f)
  }, getMapsApp)
}
