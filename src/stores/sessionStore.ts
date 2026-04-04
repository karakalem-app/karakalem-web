import { NDKPrivateKeySigner } from '@nostr-dev-kit/ndk'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { readPersistedSessionNsec } from '../lib/persistedSessionNsec'
import { applySigner, ensureNdkConnected, getNdk } from '../services/ndkService'
import { useAuthStore } from './authStore'

const STORAGE_KEY = 'karakalem-session'

type SessionState = {
  /** NIP-19 nsec — yalnızca cihazda, localStorage’da saklanır (sunucuya gitmez). */
  nsec: string | null
  /** Arayüz için önbellek; nsec’ten yeniden üretilebilir. */
  npub: string | null
  /** Hex pubkey (NDK filtreleri / etiketler için). */
  pubkeyHex: string | null
  /** Yeni anahtar çifti üretir ve oturumu açar. */
  createAnonymousIdentity: () => void
  /** Geçerli nsec ile oturumu açar (içe aktarma / giriş). */
  setNsec: (nsec: string) => void
  /** Oturumu ve cihazdaki nsec kaydını siler. */
  clearSession: () => void
  /** Relay bağlantısını başlatır (okuma/yazma öncesi). */
  connectRelays: () => Promise<void>
}

export const useSessionStore = create<SessionState>()(
  persist(
    (set) => ({
      nsec: null,
      npub: null,
      pubkeyHex: null,

      createAnonymousIdentity: () => {
        const signer = NDKPrivateKeySigner.generate()
        set({
          nsec: signer.nsec,
          npub: signer.npub,
          pubkeyHex: signer.pubkey.toLowerCase(),
        })
        applySigner(signer)
      },

      setNsec: (nsec: string) => {
        const trimmed = nsec.trim()
        const signer = new NDKPrivateKeySigner(trimmed, getNdk())
        set({
          nsec: signer.nsec,
          npub: signer.npub,
          pubkeyHex: signer.pubkey.toLowerCase(),
        })
        applySigner(signer)
      },

      clearSession: () => {
        set({ nsec: null, npub: null, pubkeyHex: null })
        applySigner(undefined)
        useAuthStore.getState().clearCachedUserProfile()
      },

      connectRelays: () => ensureNdkConnected(),
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        nsec: s.nsec,
        npub: s.npub,
        pubkeyHex: s.pubkeyHex,
      }),
      version: 3,
      migrate: (persisted, fromVersion) => {
        const p = persisted as {
          nsec?: string | null
          npub?: string | null
          pubkeyHex?: string | null
        }
        if (
          fromVersion < 3 &&
          typeof p.pubkeyHex === 'string' &&
          p.pubkeyHex.length > 0
        ) {
          return { ...p, pubkeyHex: p.pubkeyHex.toLowerCase() }
        }
        return persisted
      },
    },
  ),
)

useSessionStore.persist.onFinishHydration(() => {
  const fromState = useSessionStore.getState().nsec?.trim()
  const nsec = fromState || readPersistedSessionNsec()
  if (!nsec) return
  try {
    const signer = new NDKPrivateKeySigner(nsec, getNdk())
    applySigner(signer)
    useSessionStore.setState({
      nsec: signer.nsec,
      npub: signer.npub,
      pubkeyHex: signer.pubkey.toLowerCase(),
    })
  } catch {
    useSessionStore.setState({ nsec: null, npub: null, pubkeyHex: null })
    applySigner(undefined)
  }
})
