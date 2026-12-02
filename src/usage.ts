/**
 * Tracks how many billable Google requests the app has made this month and
 * stops before the free allowance runs out.
 *
 * Google gives each kind of request a free monthly allowance and bills past
 * it; Maps quotas on this project can't be capped in the Cloud console, so the
 * cap lives here. Counts are kept on the device and, when signed in, added to
 * the account so phone and computer share one total.
 */
export type UsageKind = 'text' | 'nearby' | 'photo' | 'lookup'
export type Counts = Record<UsageKind, number>

/** Google's free monthly allowance per kind (Maps Platform pricing, checked December 2026). */
export const FREE: Counts = { text: 1000, nearby: 1000, photo: 1000, lookup: 5000 }
/** The app stops a little short, to leave room for requests it could not count. */
export const LIMIT: Counts = { text: 950, nearby: 950, photo: 950, lookup: 4800 }
/** Google's price in US dollars per 1,000 requests beyond the free allowance (December 2026). */
export const PRICE_PER_1000: Counts = { text: 40, nearby: 40, photo: 7, lookup: 17 }

/** Rough cost of this month's requests so far, after the free allowances. */
export function estimateCost(u: Counts): number {
  let usd = 0
  for (const k of Object.keys(u) as UsageKind[]) usd += (Math.max(0, u[k] - FREE[k]) / 1000) * PRICE_PER_1000[k]
  return usd
}

export const LABEL: Record<UsageKind, string> = {
  text: 'Area and keyword searches',
  nearby: 'Near-me searches',
  photo: 'Photos',
  lookup: 'Tabelog name lookups',
}

const KEY = 'usageMonth'
const ZERO: Counts = { text: 0, nearby: 0, photo: 0, lookup: 0 }
// Google's billing month runs on Pacific time.
export const currentMonth = () =>
  new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' }).slice(0, 7)

interface Stored {
  month: string
  /** Total last reported by the account (or this device's own total for guests) */
  base: Counts
  /** Requests made here that the account has not been told about yet */
  pending: Counts
}

function load(): Stored {
  const fresh: Stored = { month: currentMonth(), base: { ...ZERO }, pending: { ...ZERO } }
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null') as Stored | null
    if (!s || s.month !== fresh.month) return fresh
    return { month: s.month, base: { ...ZERO, ...s.base }, pending: { ...ZERO, ...s.pending } }
  } catch {
    return fresh
  }
}

function save(s: Stored) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s))
  } catch {
    /* counting is best effort */
  }
  listeners.forEach((f) => f())
}

const listeners = new Set<() => void>()
export function onUsageChange(f: () => void) {
  listeners.add(f)
  return () => {
    listeners.delete(f)
  }
}

/**
 * Requests Google's console showed for 2 December 2026, made before the app
 * started counting. Added once so this month's total starts from the truth.
 */
const BEFORE_TRACKING: { month: string; counts: Counts } = {
  month: '2026-12',
  counts: { text: 25, nearby: 2, photo: 170, lookup: 4 },
}

export function getUsage(): Counts {
  const s = load()
  const out = { ...ZERO }
  const extra = s.month === BEFORE_TRACKING.month ? BEFORE_TRACKING.counts : ZERO
  for (const k of Object.keys(out) as UsageKind[]) out[k] = s.base[k] + s.pending[k] + extra[k]
  return out
}

const allowPaid = () => {
  try {
    // On unless the user chose to stop at the free allowance.
    return localStorage.getItem('allowPaid') !== 'false'
  } catch {
    return true
  }
}

/** False once this month's free allowance for `kind` is (nearly) used up. */
export function canUse(kind: UsageKind): boolean {
  return allowPaid() || getUsage()[kind] < LIMIT[kind]
}

export class LimitError extends Error {
  constructor(kind: UsageKind) {
    super(
      `This month's free Google allowance for ${LABEL[kind].toLowerCase()} is used up (${LIMIT[kind]} of ${FREE[kind]}). It resets on the 1st. Saved places, the map and Tabelog links still work.`,
    )
    this.name = 'LimitError'
  }
}

let flusher: (() => void) | undefined
let timer: ReturnType<typeof setTimeout> | undefined

/** Record one request. Call it when the request is sent. */
export function bumpUsage(kind: UsageKind) {
  const s = load()
  s.pending[kind] += 1
  save(s)
  scheduleFlush()
}

function scheduleFlush() {
  if (!flusher) return
  clearTimeout(timer)
  timer = setTimeout(() => flusher?.(), 1500)
}

/* ---- account sync (used by sync.ts) ---- */

/** Register how to send pending counts to the account; pass undefined on sign-out. */
export function setUsageFlusher(f: (() => void) | undefined) {
  flusher = f
  if (f) scheduleFlush()
}

/** Pending counts to add to the account, or null when there is nothing to send. */
export function takePending(): { month: string; counts: Counts } | null {
  const s = load()
  if (!Object.values(s.pending).some((n) => n > 0)) return null
  return { month: s.month, counts: { ...s.pending } }
}

/** The account accepted `sent`; fold it into the base so it isn't counted twice. */
export function confirmSent(sent: { month: string; counts: Counts }) {
  const s = load()
  if (s.month !== sent.month) return
  for (const k of Object.keys(sent.counts) as UsageKind[]) {
    s.pending[k] = Math.max(0, s.pending[k] - sent.counts[k])
    s.base[k] += sent.counts[k]
  }
  save(s)
}

/** Latest totals from the account. Other devices' requests arrive this way. */
export function setAccountUsage(remote: { month?: string; counts?: Partial<Counts> } | undefined) {
  const s = load()
  if (!remote || remote.month !== s.month) return
  let changed = false
  for (const k of Object.keys(ZERO) as UsageKind[]) {
    const n = remote.counts?.[k] ?? 0
    if (n > s.base[k]) {
      s.base[k] = n
      changed = true
    }
  }
  if (changed) save(s)
}
