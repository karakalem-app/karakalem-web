import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { normalizePubkeyHex } from '../lib/pubkeyNormalize'
import { publishKind3ContactList } from '../services/contactListPublish'
import { useSessionStore } from './sessionStore'

const STORAGE_KEY = 'karakalem-follows'

function scheduleKind3Publish(following: string[]) {
  queueMicrotask(() => {
    if (!useSessionStore.getState().pubkeyHex) return
    void publishKind3ContactList(following)
  })
}

type FollowsState = {
  /** Takip edilen yazarların hex pubkey listesi (yerel + Kind 3 ile relay’lere yazılır). */
  following: string[]
  follow: (pubkey: string) => void
  unfollow: (pubkey: string) => void
  toggleFollow: (pubkey: string) => void
}

export const useFollowsStore = create<FollowsState>()(
  persist(
    (set, get) => ({
      following: [],

      follow: (pubkey: string) => {
        const pk = normalizePubkeyHex(pubkey)
        if (!pk || get().following.includes(pk)) return
        const following = [...get().following, pk]
        set({ following })
        scheduleKind3Publish(following)
      },

      unfollow: (pubkey: string) => {
        const target = normalizePubkeyHex(pubkey)
        if (!target) return
        const following = get().following.filter((p) => p !== target)
        set({ following })
        scheduleKind3Publish(following)
      },

      toggleFollow: (pubkey: string) => {
        const pk = normalizePubkeyHex(pubkey)
        if (!pk) return
        const { following } = get()
        const next = following.includes(pk)
          ? following.filter((p) => p !== pk)
          : [...following, pk]
        set({ following: next })
        scheduleKind3Publish(next)
      },
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      version: 2,
      migrate: (persisted, fromVersion) => {
        const p = persisted as { following?: string[] }
        const raw = Array.isArray(p?.following) ? p.following : []
        if (fromVersion < 2) {
          return {
            following: [
              ...new Set(
                raw
                  .map((x) => normalizePubkeyHex(String(x)))
                  .filter((x): x is string => Boolean(x)),
              ),
            ],
          }
        }
        return persisted
      },
    },
  ),
)
