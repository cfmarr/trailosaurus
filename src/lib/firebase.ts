import { initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, GoogleAuthProvider } from 'firebase/auth'
import { initializeFirestore } from 'firebase/firestore'
import { getFunctions } from 'firebase/functions'
import { connectStorageEmulator, getStorage } from 'firebase/storage'

export const useEmulators = import.meta.env.VITE_USE_EMULATORS === 'true'
/** Fake payments and demo sign-in: the local emulators, and the staging project until it has Stripe keys. */
export const demoMode = useEmulators || import.meta.env.VITE_DEMO_MODE === 'true'
export const clubId: string = import.meta.env.VITE_CLUB_ID || 'potomba'

const firebaseConfig = useEmulators
  ? {
      apiKey: 'demo-key',
      authDomain: 'demo-trailosaurus.firebaseapp.com',
      projectId: 'demo-trailosaurus',
      storageBucket: 'demo-trailosaurus.appspot.com',
      appId: 'demo-app',
    }
  : {
      apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
      authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
      projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
      storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
      appId: import.meta.env.VITE_FIREBASE_APP_ID,
    }

export const firebaseApp = initializeApp(firebaseConfig)
export const auth = getAuth(firebaseApp)
export const googleProvider = new GoogleAuthProvider()

// Emulator traffic goes through the Vite dev server proxy (see vite.config.ts).
const origin = window.location.origin
const secure = window.location.protocol === 'https:'

export const db = initializeFirestore(
  firebaseApp,
  useEmulators
    ? { host: window.location.host, ssl: secure, experimentalForceLongPolling: true }
    : { experimentalForceLongPolling: true },
)
export const functions = useEmulators
  ? getFunctions(firebaseApp, `${origin}/__functions`)
  : getFunctions(firebaseApp)
export const storage = getStorage(firebaseApp)

if (useEmulators) {
  connectAuthEmulator(auth, origin, { disableWarnings: true })
  connectStorageEmulator(storage, window.location.hostname, Number(window.location.port) || (secure ? 443 : 80))
  // connectStorageEmulator always uses http; match the page when served over https.
  ;(storage as unknown as { _protocol: string })._protocol = secure ? 'https' : 'http'
}
