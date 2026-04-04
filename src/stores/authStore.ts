import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { normalizePubkeyHex } from '../lib/pubkeyNormalize'

const STORAGE_KEY = 'karakalem-auth'

/**
 * NDK `fetchProfile` / Kind 0 meta verisinin cihaz önbelleği.
 * Bu alanlar .txt kimlik yedeğine asla yazılmaz; relay’lerden tekrar çekilebilir.
 */
export type AuthUserProfile = {
  displayName?: string
  name?: string
  about?: string
  picture?: string
  banner?: string
  website?: string
  nip05?: string
  lud16?: string
}

/**
 * Bileşenlerde kullanılacak birleşik kimlik görünümü (nsec tek kaynak: `sessionStore`).
 */
export type AuthIdentityState = {
  /** Gizli anahtar — kalıcı olarak `useSessionStore` içinde tutulur; burada yalnızca tip sözleşmesi. */
  nsec: string | null
  npub: string | null
  pubkeyHex: string | null
  userProfile: AuthUserProfile | null
}

type AuthStoreState = {
  /**
   * `userProfile` önbelleği hangi hex pubkey’e ait.
   * Oturumdaki `pubkeyHex` ile uyuşmuyorsa önbellek geçersiz sayılmalıdır.
   */
  profileOwnerPubkeyHex: string | null
  userProfile: AuthUserProfile | null

  /** Tam profil önbelleğini yazar (relay’den gelen snapshot). */
  setCachedUserProfile: (
    pubkeyHex: string,
    profile: AuthUserProfile | null,
  ) => void

  /** Mevcut önbellekte kısmi güncelleme (ör. yalnızca avatar URL’si). */
  patchCachedUserProfile: (patch: Partial<AuthUserProfile>) => void

  /** Çıkış veya hesap değişiminde profil önbelleğini temizler. */
  clearCachedUserProfile: () => void

  /**
   * Oturum pubkey’i biliniyorsa önbelleğin hâlâ geçerli olup olmadığını döner.
   * `false` ise `clearCachedUserProfile` veya yeni `setCachedUserProfile` çağrılmalıdır.
   */
  isProfileCacheForPubkey: (pubkeyHex: string | null | undefined) => boolean
}

export const useAuthStore = create<AuthStoreState>()(
  persist(
    (set, get) => ({
      profileOwnerPubkeyHex: null,
      userProfile: null,

      setCachedUserProfile: (pubkeyHex, profile) => {
        const owner = normalizePubkeyHex(pubkeyHex)
        set({
          profileOwnerPubkeyHex: owner,
          userProfile: profile,
        })
      },

      patchCachedUserProfile: (patch) => {
        const cur = get().userProfile
        if (!cur) return
        set({ userProfile: { ...cur, ...patch } })
      },

      clearCachedUserProfile: () => {
        set({
          profileOwnerPubkeyHex: null,
          userProfile: null,
        })
      },

      isProfileCacheForPubkey: (pubkeyHex) => {
        const q = normalizePubkeyHex(pubkeyHex)
        const owner = get().profileOwnerPubkeyHex
        return Boolean(q && owner && owner === q)
      },
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        profileOwnerPubkeyHex: s.profileOwnerPubkeyHex,
        userProfile: s.userProfile,
      }),
      version: 2,
      migrate: (persisted, fromVersion) => {
        const p = persisted as {
          profileOwnerPubkeyHex?: string | null
          userProfile?: AuthUserProfile | null
        }
        if (fromVersion < 2) {
          const owner = normalizePubkeyHex(p.profileOwnerPubkeyHex)
          return { ...p, profileOwnerPubkeyHex: owner }
        }
        return persisted
      },
    },
  ),
)
