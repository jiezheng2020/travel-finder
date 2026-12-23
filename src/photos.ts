import { cloudEnabled } from './firebaseConfig'
import { firestore } from './sync'

/**
 * Photos you attach to notes. Each is shrunk on the phone to a JPEG of at most
 * 1280 px (about 150 KB) and kept twice: on this device (IndexedDB, so it shows
 * offline) and, when signed in, in your account at users/{uid}/photos/{id} so
 * every device has it. A note only lists photo ids.
 */

const MAX_SIDE = 1280
const MAX_BYTES = 700_000 // Firestore documents top out at 1 MB

// ---- On this device ----
let dbp: Promise<IDBDatabase> | undefined
const idb = () =>
  (dbp ??= new Promise((resolve, reject) => {
    const r = indexedDB.open('note-photos', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('photos')
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  }))
async function local<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest): Promise<T | undefined> {
  try {
    const db = await idb()
    return await new Promise<T>((resolve, reject) => {
      const req = f(db.transaction('photos', mode).objectStore('photos'))
      req.onsuccess = () => resolve(req.result as T)
      req.onerror = () => reject(req.error)
    })
  } catch {
    return undefined
  }
}

// ---- Shrinking ----
async function loadImage(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    return img
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}

/** A JPEG data URL small enough for one Firestore document. */
export async function shrink(file: File): Promise<string> {
  const img = await loadImage(file)
  let side = MAX_SIDE
  for (let attempt = 0; attempt < 5; attempt++) {
    const scale = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight))
    const c = document.createElement('canvas')
    c.width = Math.round(img.naturalWidth * scale)
    c.height = Math.round(img.naturalHeight * scale)
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
    const url = c.toDataURL('image/jpeg', 0.72)
    if (url.length < MAX_BYTES) return url
    side = Math.round(side * 0.75)
  }
  throw new Error('That photo is too large to attach.')
}

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8)

/** Keep a photo; returns its id. Saved to the account too when `uid` is given. */
export async function savePhoto(dataUrl: string, uid?: string): Promise<string> {
  const id = newId()
  await local('readwrite', (s) => s.put(dataUrl, id))
  if (uid && cloudEnabled) {
    const { store, db } = await firestore()
    await store.setDoc(store.doc(db, 'users', uid, 'photos', id), { d: dataUrl, at: store.serverTimestamp() })
  }
  return id
}

const memory = new Map<string, string>()

/** A photo by id: from this device, else from the account (then kept here). */
export async function loadPhoto(id: string, uid?: string): Promise<string | undefined> {
  const hit = memory.get(id) ?? (await local<string>('readonly', (s) => s.get(id)))
  if (hit) {
    memory.set(id, hit)
    return hit
  }
  if (!uid || !cloudEnabled) return undefined
  try {
    const { store, db } = await firestore()
    const snap = await store.getDoc(store.doc(db, 'users', uid, 'photos', id))
    const d = snap.data()?.d as string | undefined
    if (d) {
      memory.set(id, d)
      await local('readwrite', (s) => s.put(d, id))
    }
    return d
  } catch {
    return undefined
  }
}

export async function deletePhoto(id: string, uid?: string) {
  memory.delete(id)
  await local('readwrite', (s) => s.delete(id))
  if (uid && cloudEnabled) {
    try {
      const { store, db } = await firestore()
      await store.deleteDoc(store.doc(db, 'users', uid, 'photos', id))
    } catch {
      /* left behind in the account; harmless */
    }
  }
}
