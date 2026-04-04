import { initializeApp, type FirebaseOptions } from 'firebase/app'
import {
  getAnalytics,
  isSupported,
  logEvent,
  type Analytics,
} from 'firebase/analytics'

let analyticsRef: Analytics | null = null

function readFirebaseOptions(): FirebaseOptions | null {
  const apiKey = import.meta.env.VITE_FIREBASE_API_KEY?.trim()
  if (!apiKey) return null
  return {
    apiKey,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID,
    measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || undefined,
  }
}

/** Yalnızca üretimde; tarayıcı Analytics destekliyorsa ölçüm başlatılır. */
export async function initFirebaseAnalytics(): Promise<void> {
  if (!import.meta.env.PROD) return
  const options = readFirebaseOptions()
  if (!options?.projectId || !options.appId) return

  const app = initializeApp(options)
  if (await isSupported()) {
    analyticsRef = getAnalytics(app)
  }
}

/**
 * React Router ile client-side gezinme için GA4 `page_view`.
 * İlk yükleme için SDK’nın otomatik olayını kullanırız; burada yalnızca rota değişimleri.
 * (`index.html`’e ayrıca gtag yapıştırmayın — aynı measurement ID ile çift sayım olur.)
 */
export function trackGa4PageView(pathWithQuery: string): void {
  if (!import.meta.env.PROD || !analyticsRef) return
  logEvent(analyticsRef, 'page_view', {
    page_path: pathWithQuery,
    page_location:
      typeof window !== 'undefined'
        ? `${window.location.origin}${pathWithQuery}`
        : undefined,
    page_title: typeof document !== 'undefined' ? document.title : undefined,
  })
}
