import { firestore } from './sync'

/**
 * Short share links. A shared trip or plan is packed into text either way: a
 * long link carries that text itself, a short one keeps it in Firestore at
 * shares/{id}, where anyone with the id can read it and only you can remove it.
 */

export type ShareKind = 'trip' | 'plan'
export const SHORT_HASH: Record<ShareKind, string> = { trip: '#t=', plan: '#p=' }

export interface ShareInfo {
  id: string
  title: string
  /** When it was made, in milliseconds */
  at: number
}

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'

/** Twelve random letters and digits: far too many combinations to guess. */
function newCode(): string {
  let out = ''
  while (out.length < 12) for (const b of crypto.getRandomValues(new Uint8Array(16))) if (b < 224 && out.length < 12) out += LETTERS[b % 56]
  return out
}

const inTime = <T,>(p: Promise<T>, ms = 10_000): Promise<T> =>
  Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new Error('timeout')), ms))])

const linkTo = (kind: ShareKind, id: string) => `${location.origin}${location.pathname}${SHORT_HASH[kind]}${id}`

/** Saves the packed text and returns a short link to it. */
export async function makeShort(uid: string, kind: ShareKind, title: string, code: string): Promise<string> {
  const id = newCode()
  const { store, db } = await firestore()
  await inTime(store.setDoc(store.doc(db, 'shares', id), { owner: uid, kind, title: title.slice(0, 200), code, at: store.serverTimestamp() }))
  return linkTo(kind, id)
}

/** The packed text behind a short link. */
export async function readShort(id: string): Promise<string> {
  if (!/^[A-Za-z0-9]{12}$/.test(id)) throw new Error('bad link')
  const { store, db } = await firestore()
  const snap = await inTime(store.getDoc(store.doc(db, 'shares', id)))
  const code = snap.data()?.code
  if (typeof code !== 'string') throw new Error('gone')
  return code
}

/** The links you have made, newest first. */
export async function myShares(uid: string, kind: ShareKind): Promise<ShareInfo[]> {
  const { store, db } = await firestore()
  const found = await inTime(store.getDocs(store.query(store.collection(db, 'shares'), store.where('owner', '==', uid))))
  return found.docs
    .filter((d) => d.data().kind === kind)
    .map((d) => ({ id: d.id, title: String(d.data().title), at: d.data().at?.toMillis?.() ?? Date.now() }))
    .sort((a, b) => b.at - a.at)
}

export async function endShare(id: string): Promise<void> {
  const { store, db } = await firestore()
  await inTime(store.deleteDoc(store.doc(db, 'shares', id)))
}

/** What to say when a shared link won't open. */
export const openError = (e: unknown) => {
  const why = (e as Error)?.message
  if (why === 'gone') return 'This link has been turned off. Ask for a new one.'
  if (why === 'timeout' || (e as { code?: string })?.code === 'unavailable') return "Couldn't load this. Check your connection and open the link again."
  return 'This link is incomplete. Ask for it to be sent again.'
}
