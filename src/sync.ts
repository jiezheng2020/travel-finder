import { useCallback, useEffect, useRef, useState } from 'react'
import { cloudEnabled, firebaseConfig, useEmulator } from './firebaseConfig'
import { EMPTY_PLAN, type Plan } from './plan'
import type { CityNotes, PlaceNotes } from './notes'
import type { Trips } from './trips'
import type { Place } from './types'
import { confirmSent, setAccountUsage, setUsageFlusher, takePending, type Counts } from './usage'

/** What is kept in the cloud for each account. */
interface CloudDoc {
  saved: Place[]
  apiKey: string
  showPhotos: boolean
  /** Ids of places already looked at on the map */
  seen: string[]
  /** Ids of places hidden with Skip */
  skipped: string[]
  /** Trip dates and what is planned for each day */
  plan: Plan
  /** Your notes on places, by place id */
  notes: PlaceNotes
  /** Your notes on cities, by city name */
  cityNotes: CityNotes
  /** Trips you took, by id */
  trips: Trips
}

const hasPlan = (p: Plan | undefined): p is Plan => !!p && (!!p.start || Object.keys(p.days ?? {}).length > 0)
const union = (a: string[], b: string[]) => [...new Set([...a, ...b])]

export interface CloudUser {
  uid: string
  email: string | null
}

export type SyncStatus = 'off' | 'loading' | 'signed-out' | 'syncing' | 'synced' | 'error'

// Firebase is loaded only when accounts are configured, to keep the app small.
let loading: ReturnType<typeof load> | undefined
const fb = () => (loading ??= load())

async function load() {
  const [{ initializeApp, getApps }, auth, store] = await Promise.all([
    import('firebase/app'),
    import('firebase/auth'),
    import('firebase/firestore'),
  ])
  const fresh = getApps().length === 0
  const app = fresh
    ? initializeApp(useEmulator ? { apiKey: 'demo', projectId: 'demo-japan-finder' } : firebaseConfig)
    : getApps()[0]
  const authInst = auth.getAuth(app)
  const db = store.getFirestore(app)
  if (fresh && useEmulator) {
    auth.connectAuthEmulator(authInst, 'http://127.0.0.1:9099', { disableWarnings: true })
    store.connectFirestoreEmulator(db, '127.0.0.1', 8080)
  }
  return { auth, store, authInst, db }
}

/** Firestore for code outside this file (your attached photos), once accounts are set up. */
export const firestore = async () => {
  const { store, db } = await fb()
  return { store, db }
}

function friendly(e: unknown): string {
  const code = (e as { code?: string })?.code ?? ''
  const map: Record<string, string> = {
    'auth/invalid-credential': 'Wrong email or password.',
    'auth/wrong-password': 'Wrong email or password.',
    'auth/user-not-found': 'No account with that email. Tap Create account.',
    'auth/email-already-in-use': 'That email already has an account. Tap Sign in.',
    'auth/weak-password': 'Use a password of at least 6 characters.',
    'auth/invalid-email': 'That email address looks wrong.',
    'auth/popup-closed-by-user': 'Sign-in was cancelled.',
    'auth/popup-blocked': 'The sign-in popup was blocked. Allow popups or use email and password.',
    'auth/unauthorized-domain': 'This site is not on the Firebase authorized domains list yet.',
    'auth/operation-not-allowed': 'This sign-in method is not turned on in Firebase.',
    'permission-denied': 'Cloud save was refused. Check the Firestore rules.',
  }
  return map[code] ?? (e as Error)?.message ?? 'Something went wrong.'
}

/** Combine two saved lists; entries in `preferred` win when both have a place. */
export function mergeSaved(preferred: Place[], other: Place[]): Place[] {
  const ids = new Set(preferred.map((p) => p.id))
  return [...preferred, ...other.filter((p) => !ids.has(p.id))]
}

const clean = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) // drops undefined fields
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

interface Local extends CloudDoc {
  setSaved: (p: Place[]) => void
  setApiKey: (k: string) => void
  setShowPhotos: (b: boolean) => void
  setSeen: (ids: string[]) => void
  setSkipped: (ids: string[]) => void
  setPlan: (p: Plan) => void
  setNotes: (n: PlaceNotes) => void
  setCityNotes: (n: CityNotes) => void
  setTrips: (t: Trips) => void
}

/**
 * Keeps favorites, notes and settings in step with the signed-in account.
 * First sign-in on a device merges what is on the device with the account;
 * after that the account is the source of truth and changes flow both ways.
 */
export function useCloudSync(local: Local) {
  const [user, setUser] = useState<CloudUser | null>(null)
  const [status, setStatus] = useState<SyncStatus>(cloudEnabled ? 'loading' : 'off')
  const [loaded, setLoaded] = useState(false) // account data has arrived on this device
  const [error, setError] = useState('')
  const [tick, setTick] = useState(0) // bumped after each cloud snapshot
  const ready = useRef(false) // true once the first cloud snapshot is merged
  const lastCloud = useRef<CloudDoc | null>(null)
  const dirty = useRef(false) // device has changes that are not uploaded yet
  const localRef = useRef(local)
  localRef.current = local

  // Track sign-in state.
  useEffect(() => {
    if (!cloudEnabled) return
    let stop = () => {}
    let cancelled = false
    fb().then(({ auth, authInst }) => {
      if (cancelled) return
      stop = auth.onAuthStateChanged(authInst, (u) => {
        ready.current = false
        dirty.current = false
        lastCloud.current = null
        setUser(u ? { uid: u.uid, email: u.email } : null)
        setLoaded(false)
        setStatus(u ? 'syncing' : 'signed-out')
      })
    })
    return () => {
      cancelled = true
      stop()
    }
  }, [])

  // Cloud -> device.
  useEffect(() => {
    if (!user) return
    let stop = () => {}
    let cancelled = false
    fb().then(({ store, db }) => {
      if (cancelled) return
      const ref = store.doc(db, 'users', user.uid)
      stop = store.onSnapshot(
        ref,
        // Also fire when a cached snapshot is confirmed by the server.
        { includeMetadataChanges: true },
        (snap) => {
          // Ignore echoes of our own writes that have not reached the server yet.
          if (snap.metadata.hasPendingWrites) return
          // The first merge must use the real server copy, never an empty offline cache.
          if (!ready.current && snap.metadata.fromCache) return
          // Our own upload is on its way and will replace this snapshot.
          if (dirty.current) return
          const l = localRef.current
          const remote = snap.data() as
            | (Partial<CloudDoc> & { usage?: { month?: string; counts?: Partial<Counts> } })
            | undefined
          setAccountUsage(remote?.usage)
          let next: CloudDoc
          if (!ready.current) {
            // First sync on this device: keep everything from both sides.
            next = {
              saved: mergeSaved(remote?.saved ?? [], l.saved),
              apiKey: remote?.apiKey || l.apiKey,
              showPhotos: remote?.showPhotos ?? l.showPhotos,
              seen: union(remote?.seen ?? [], l.seen),
              skipped: union(remote?.skipped ?? [], l.skipped),
              plan: hasPlan(remote?.plan) ? remote.plan : l.plan,
              // Notes from both sides; the account's copy wins for a place or city on both.
              notes: { ...l.notes, ...remote?.notes },
              cityNotes: { ...l.cityNotes, ...remote?.cityNotes },
              trips: { ...l.trips, ...remote?.trips },
            }
            ready.current = true
            setLoaded(true)
          } else {
            next = {
              saved: remote?.saved ?? [],
              apiKey: remote?.apiKey ?? '',
              showPhotos: remote?.showPhotos ?? false,
              seen: remote?.seen ?? [],
              skipped: remote?.skipped ?? [],
              plan: remote?.plan ?? EMPTY_PLAN,
              notes: remote?.notes ?? {},
              cityNotes: remote?.cityNotes ?? {},
              trips: remote?.trips ?? {},
            }
          }
          next = clean(next)
          const remoteDoc = remote
            ? clean({
                saved: remote.saved ?? [],
                apiKey: remote.apiKey ?? '',
                showPhotos: remote.showPhotos ?? false,
                seen: remote.seen ?? [],
                skipped: remote.skipped ?? [],
                plan: remote.plan ?? EMPTY_PLAN,
                notes: remote.notes ?? {},
                cityNotes: remote.cityNotes ?? {},
                trips: remote.trips ?? {},
              })
            : null
          lastCloud.current = remoteDoc
          if (!same(next.saved, clean(l.saved))) l.setSaved(next.saved)
          if (next.apiKey !== l.apiKey) l.setApiKey(next.apiKey)
          if (next.showPhotos !== l.showPhotos) l.setShowPhotos(next.showPhotos)
          if (!same(next.seen, l.seen)) l.setSeen(next.seen)
          if (!same(next.skipped, l.skipped)) l.setSkipped(next.skipped)
          if (!same(next.plan, clean(l.plan))) l.setPlan(next.plan)
          if (!same(next.notes, clean(l.notes))) l.setNotes(next.notes)
          if (!same(next.cityNotes, clean(l.cityNotes))) l.setCityNotes(next.cityNotes)
          if (!same(next.trips, clean(l.trips))) l.setTrips(next.trips)
          if (same(next, remoteDoc)) setStatus('synced')
          else dirty.current = true // the device -> cloud effect below uploads the merge
          setTick((n) => n + 1)
        },
        (e) => {
          setStatus('error')
          setError(friendly(e))
          setLoaded(true) // don't hold the app on a loading screen
        },
      )
    })
    return () => {
      cancelled = true
      stop()
    }
  }, [user])

  // Usage counters: add this device's new requests to the account's monthly total.
  useEffect(() => {
    if (!user) return
    let busy = false
    const flush = async () => {
      const sent = takePending()
      if (!sent || busy) return
      busy = true
      try {
        const { store, db } = await fb()
        const inc: Record<string, unknown> = {}
        for (const [k, n] of Object.entries(sent.counts)) if (n > 0) inc[k] = store.increment(n)
        const ref = store.doc(db, 'users', user.uid)
        // A transaction so a new month starts from zero instead of adding to last month.
        await store.runTransaction(db, async (tx) => {
          const cur = (await tx.get(ref)).data()?.usage as { month?: string } | undefined
          if (cur?.month === sent.month) tx.set(ref, { usage: { counts: inc } }, { merge: true })
          else tx.set(ref, { usage: { month: sent.month, counts: sent.counts } }, { merge: true })
        })
        confirmSent(sent)
      } catch {
        /* stays pending; the next request retries */
      } finally {
        busy = false
      }
    }
    setUsageFlusher(flush)
    return () => setUsageFlusher(undefined)
  }, [user])

  // Device -> cloud.
  const { saved, apiKey, showPhotos, seen, skipped, plan, notes, cityNotes, trips } = local
  useEffect(() => {
    if (!user || !ready.current) return
    const mine = clean({ saved, apiKey, showPhotos, seen, skipped, plan, notes, cityNotes, trips })
    if (same(mine, lastCloud.current)) {
      dirty.current = false
      return
    }
    dirty.current = true
    setStatus('syncing')
    const t = setTimeout(async () => {
      try {
        const { store, db } = await fb()
        lastCloud.current = mine
        // Only these fields are replaced: the document also holds this month's usage counters.
        await store.setDoc(
          store.doc(db, 'users', user.uid),
          { ...mine, updatedAt: store.serverTimestamp() },
          { mergeFields: [...Object.keys(mine), 'updatedAt'] },
        )
        dirty.current = false
        setStatus('synced')
        setError('')
      } catch (e) {
        setStatus('error')
        setError(friendly(e))
      }
    }, 600)
    return () => clearTimeout(t)
    // `tick` makes the upload run once the first snapshot has been merged.
  }, [user, saved, apiKey, showPhotos, seen, skipped, plan, notes, cityNotes, trips, tick])

  const run = useCallback(async (f: (x: Awaited<ReturnType<typeof fb>>) => Promise<unknown>) => {
    setError('')
    try {
      await f(await fb())
      return true
    } catch (e) {
      setError(friendly(e))
      return false
    }
  }, [])

  return {
    enabled: cloudEnabled,
    user,
    status,
    loaded,
    error,
    signInGoogle: () =>
      run(({ auth, authInst }) => auth.signInWithPopup(authInst, new auth.GoogleAuthProvider())),
    signInEmail: (email: string, password: string) =>
      run(({ auth, authInst }) => auth.signInWithEmailAndPassword(authInst, email, password)),
    createAccount: (email: string, password: string) =>
      run(({ auth, authInst }) => auth.createUserWithEmailAndPassword(authInst, email, password)),
    resetPassword: (email: string) =>
      run(({ auth, authInst }) => auth.sendPasswordResetEmail(authInst, email)),
    signOut: () => run(({ auth, authInst }) => auth.signOut(authInst)),
  }
}

export type CloudSync = ReturnType<typeof useCloudSync>
