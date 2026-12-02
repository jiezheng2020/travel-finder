/**
 * A rough count of Google requests made from this device today, so the
 * user can see where their free allowance goes. Google's own figures live in
 * the Cloud console; this is only what this browser has sent.
 */
export type UsageKind = 'search' | 'lookup' | 'photo'
export interface Usage {
  date: string
  search: number
  lookup: number
  photo: number
}

const KEY = 'usage'
// Google's daily quotas reset at midnight Pacific time.
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' })

export function getUsage(): Usage {
  const empty: Usage = { date: today(), search: 0, lookup: 0, photo: 0 }
  try {
    const u = JSON.parse(localStorage.getItem(KEY) || 'null') as Usage | null
    return u && u.date === empty.date ? { ...empty, ...u } : empty
  } catch {
    return empty
  }
}

export function bumpUsage(kind: UsageKind) {
  try {
    const u = getUsage()
    u[kind] += 1
    localStorage.setItem(KEY, JSON.stringify(u))
  } catch {
    /* counting is best effort */
  }
}
