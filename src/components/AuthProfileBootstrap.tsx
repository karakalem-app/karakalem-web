import { useEffect, useRef } from 'react'
import { ndkUserProfileToAuth } from '../lib/ndkProfileToAuth'
import { normalizePubkeyHex } from '../lib/pubkeyNormalize'
import {
  ensureNdkConnected,
  explicitRelaySubscriptionOpts,
  getNdk,
} from '../services/ndkService'
import { useAuthStore } from '../stores/authStore'
import { usePersistHydration } from '../hooks/usePersistHydration'
import { useSessionStore } from '../stores/sessionStore'
import type { AuthUserProfile } from '../stores/authStore'

const PROFILE_FETCH_TIMEOUT_MS = 12_000

function profileLooksEmpty(p: AuthUserProfile | null): boolean {
  if (!p) return true
  return !Object.values(p).some(
    (v) => typeof v === 'string' && v.trim().length > 0,
  )
}

/**
 * Oturum + auth persist hazır olduktan sonra, pubkey için önbellek yoksa veya boşsa
 * Kind 0’ı relay’den çekip `authStore`’a yazar (soğuk açılışta başlık/avatar için).
 */
export function AuthProfileBootstrap() {
  const hydrated = usePersistHydration()
  const pubkeyHex = useSessionStore((s) => s.pubkeyHex)
  const ranForKey = useRef<string | null>(null)

  useEffect(() => {
    const pk = normalizePubkeyHex(pubkeyHex)
    if (!hydrated || !pk) {
      if (!pk) ranForKey.current = null
      return
    }

    const go = () => {
      if (ranForKey.current === pk) return
      const auth = useAuthStore.getState()
      const need =
        !auth.isProfileCacheForPubkey(pk) ||
        profileLooksEmpty(auth.userProfile)
      if (!need) return

      ranForKey.current = pk
      void (async () => {
        try {
          await ensureNdkConnected()
          const ndk = getNdk()
          const user = ndk.getUser({ pubkey: pk })
          const p = await Promise.race([
            user.fetchProfile({
              closeOnEose: true,
              ...explicitRelaySubscriptionOpts(),
            }),
            new Promise<null>((resolve) =>
              window.setTimeout(() => resolve(null), PROFILE_FETCH_TIMEOUT_MS),
            ),
          ]).catch(() => null)
          const mapped = ndkUserProfileToAuth(
            p != null && typeof p === 'object'
              ? (p as Record<string, string | number | undefined>)
              : undefined,
          )
          useAuthStore.getState().setCachedUserProfile(pk, mapped)
        } catch {
          /* Ağ kapalı / relay yok — sessiz. */
        }
      })()
    }

    if (useAuthStore.persist.hasHydrated()) {
      go()
      return
    }

    return useAuthStore.persist.onFinishHydration(() => {
      go()
    })
  }, [hydrated, pubkeyHex])

  return null
}
