import { useEffect, useRef } from 'react'
import { usePersistHydration } from '../hooks/usePersistHydration'
import { normalizePubkeyHex } from '../lib/pubkeyNormalize'
import { mergeKind3FollowsFromRelay } from '../services/followListSync'
import { useFollowsStore } from '../stores/followsStore'
import { useSessionStore } from '../stores/sessionStore'

/**
 * Oturum + takip persist hazır olduktan sonra Kind 3 ile listeyi bir kez birleştirir.
 */
export function FollowListBootstrap() {
  const hydrated = usePersistHydration()
  const pubkeyHex = useSessionStore((s) => s.pubkeyHex)
  const ranForKey = useRef<string | null>(null)

  useEffect(() => {
    if (!hydrated) return
    const pk = normalizePubkeyHex(pubkeyHex)
    if (!pk) {
      ranForKey.current = null
      return
    }

    const run = () => {
      if (ranForKey.current === pk) return
      ranForKey.current = pk
      void mergeKind3FollowsFromRelay(pk)
    }

    if (useFollowsStore.persist.hasHydrated()) {
      run()
      return
    }

    return useFollowsStore.persist.onFinishHydration(() => {
      run()
    })
  }, [hydrated, pubkeyHex])

  return null
}
