import { useEffect, useState } from 'react'
import { useSessionStore } from '../stores/sessionStore'

/**
 * Zustand persist localStorage’dan okunana kadar bekler;
 * yanlış “çıkış yapmış” yönlendirmesini önler.
 */
export function usePersistHydration(): boolean {
  const [hydrated, setHydrated] = useState(() =>
    useSessionStore.persist.hasHydrated(),
  )

  useEffect(() => {
    if (useSessionStore.persist.hasHydrated()) {
      queueMicrotask(() => setHydrated(true))
      return
    }
    return useSessionStore.persist.onFinishHydration(() => {
      setHydrated(true)
    })
  }, [])

  return hydrated
}
