/**
 * Firebase web config for sign-in and sync.
 *
 * These values identify the Firebase project; they are not secrets and are
 * meant to ship in client code. What protects the data is the Firestore
 * security rules in firestore.rules (each user can only read and write
 * their own document).
 *
 * Leave apiKey empty to run without accounts: everything stays on the device.
 */
export const firebaseConfig = {
  apiKey: 'AIzaSyDx9f9ODg0y1kUKzZkieYrjLgL4IF6Uwe4',
  authDomain: 'project-a61f88eb-eb4c-4f63-87a.firebaseapp.com',
  projectId: 'project-a61f88eb-eb4c-4f63-87a',
  appId: '1:1027908824630:web:90b28d120e1779513ab297',
}

/** `VITE_FIREBASE_EMULATOR=1 npm run dev` uses the local Firebase emulators (see README). */
export const useEmulator = Boolean(import.meta.env.VITE_FIREBASE_EMULATOR)

export const cloudEnabled = useEmulator || Boolean(firebaseConfig.apiKey && firebaseConfig.projectId)
