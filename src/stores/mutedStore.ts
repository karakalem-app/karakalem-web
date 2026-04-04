import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { normalizePubkeyHex } from '../lib/pubkeyNormalize'

const STORAGE_KEY = 'karakalem-muted-pubkeys'

type MutedState = {
  /** Hex pubkey’ler (küçük harf); keşfet ve ana akışta gizlenir. */
  mutedPubkeys: string[]
  mutePubkey: (pubkeyHex: string) => void
  unmutePubkey: (pubkeyHex: string) => void
  clearMuted: () => void
}

export const useMutedStore = create<MutedState>()(
  persist(
    (set, get) => ({
      mutedPubkeys: [],

      mutePubkey: (pubkeyHex: string) => {
        const pk = normalizePubkeyHex(pubkeyHex)
        if (!pk || get().mutedPubkeys.includes(pk)) return
        set({ mutedPubkeys: [...get().mutedPubkeys, pk] })
      },

      unmutePubkey: (pubkeyHex: string) => {
        const pk = normalizePubkeyHex(pubkeyHex)
        if (!pk) return
        set({
          mutedPubkeys: get().mutedPubkeys.filter((p) => p !== pk),
        })
      },

      clearMuted: () => set({ mutedPubkeys: [] }),
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      version: 2,
      migrate: (persisted, fromVersion) => {
        const p = persisted as { mutedPubkeys?: string[] }
        const raw = Array.isArray(p?.mutedPubkeys) ? p.mutedPubkeys : []
        if (fromVersion < 2) {
          return {
            mutedPubkeys: [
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
