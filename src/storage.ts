import { useEffect, useState } from 'react'

function read<T>(store: Storage, key: string, fallback: T): T {
  try {
    const raw = store.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

/**
 * useState that persists on this device. `session: true` keeps the value only
 * until the app is closed, which is what Google's terms allow for search results.
 */
export function useStored<T>(key: string, fallback: T, opts?: { session?: boolean }) {
  const store = () => (opts?.session ? sessionStorage : localStorage)
  const [value, setValue] = useState<T>(() => read(store(), key, fallback))
  useEffect(() => {
    try {
      store().setItem(key, JSON.stringify(value))
    } catch {
      /* storage full or blocked: keep working in memory */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, value])
  return [value, setValue] as const
}
