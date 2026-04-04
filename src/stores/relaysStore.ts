import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import {
  DEFAULT_RELAYS_OFF_BY_DEFAULT,
  DEFAULT_RELAY_URLS,
  RELAYS_EXCLUDED_FROM_POOL,
} from '../config/relays'

const STORAGE_KEY = 'karakalem-relays-extra'

function normalizeRelayUrl(raw: string): string | null {
  const t = raw.trim()
  if (!t) return null
  let u = t
  if (u.startsWith('http://')) u = `ws://${u.slice(7)}`
  else if (u.startsWith('https://')) u = `wss://${u.slice(8)}`
  else if (!u.startsWith('ws://') && !u.startsWith('wss://')) u = `wss://${u}`
  u = u.replace(/\/+$/, '')
  try {
    const parsed = new URL(u)
    if (parsed.protocol !== 'wss:' && parsed.protocol !== 'ws:') return null
    return u
  } catch {
    return null
  }
}

const DEPRECATED_EXTRA_RELAY_HOSTS = new Set(['relay.damus.io'])

function stripDeprecatedExtraRelays(urls: string[]): string[] {
  return urls.filter((u) => {
    try {
      const host = new URL(u).hostname.toLowerCase()
      return !DEPRECATED_EXTRA_RELAY_HOSTS.has(host)
    } catch {
      return true
    }
  })
}

function mergeRelayLists(
  extra: string[],
  disabledDefaultUrls: string[],
): string[] {
  const disabled = new Set(disabledDefaultUrls.map((u) => u.toLowerCase()))
  const excluded = new Set(
    RELAYS_EXCLUDED_FROM_POOL.map((u) => u.toLowerCase()),
  )
  const defaultKeys = new Set(
    DEFAULT_RELAY_URLS.map((u) => u.toLowerCase()),
  )
  const seen = new Set<string>()
  const out: string[] = []
  for (const url of DEFAULT_RELAY_URLS) {
    if (disabled.has(url.toLowerCase())) continue
    const key = url.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(url)
  }
  for (const raw of extra) {
    const normalized = normalizeRelayUrl(raw)
    if (!normalized) continue
    const key = normalized.toLowerCase()
    if (seen.has(key)) continue
    if (excluded.has(key)) continue
    if (defaultKeys.has(key) && disabled.has(key)) continue
    seen.add(key)
    out.push(normalized)
  }
  return out
}

function mergeQuietDefaultsIntoDisabled(
  disabled: string[],
): string[] {
  const low = new Set(disabled.map((u) => u.toLowerCase()))
  const next = [...disabled]
  for (const u of DEFAULT_RELAYS_OFF_BY_DEFAULT) {
    if (!low.has(u.toLowerCase())) {
      next.push(u)
      low.add(u.toLowerCase())
    }
  }
  return next
}

function sanitizePersistedRelays(
  extra: string[],
  disabled: string[],
): { extraRelayUrls: string[]; disabledDefaultRelayUrls: string[] } {
  const exLow = new Set(
    RELAYS_EXCLUDED_FROM_POOL.map((u) => u.toLowerCase()),
  )
  const defLow = new Set(DEFAULT_RELAY_URLS.map((u) => u.toLowerCase()))
  const nextExtra: string[] = []
  const seen = new Set<string>()
  for (const e of extra) {
    const n = normalizeRelayUrl(e)
    if (!n) continue
    const k = n.toLowerCase()
    if (exLow.has(k) || seen.has(k)) continue
    seen.add(k)
    nextExtra.push(n)
  }
  const nextDisabled = disabled.filter((d) =>
    defLow.has(d.toLowerCase()),
  )
  return {
    extraRelayUrls: nextExtra,
    disabledDefaultRelayUrls: nextDisabled,
  }
}

type RelaysState = {
  /** Kullanıcının eklediği relay’ler (varsayılanların üzerine eklenir). */
  extraRelayUrls: string[]
  /**
   * `DEFAULT_RELAY_URLS` içinden kapatılanlar (tam wss dizesi, listedeki ile aynı).
   */
  disabledDefaultRelayUrls: string[]
  addRelayUrl: (raw: string) => { ok: boolean; error?: string }
  removeRelayUrl: (url: string) => void
  resetExtraRelays: () => void
  /** Varsayılan havuzdaki bir ucu kullan / kullanma (devre dışı listesine alır). */
  toggleDefaultRelay: (canonicalUrl: string) => void
  /** Tüm varsayılanları tekrar açar. */
  enableAllDefaultRelays: () => void
  getEffectiveRelayUrls: () => string[]
}

export const useRelaysStore = create<RelaysState>()(
  persist(
    (set, get) => ({
      extraRelayUrls: [],
      disabledDefaultRelayUrls: [...DEFAULT_RELAYS_OFF_BY_DEFAULT],

      addRelayUrl: (raw: string) => {
        const normalized = normalizeRelayUrl(raw)
        if (!normalized) {
          return { ok: false, error: 'Geçerli bir ws veya wss adresi gir.' }
        }
        const low = normalized.toLowerCase()
        if (
          RELAYS_EXCLUDED_FROM_POOL.some((u) => u.toLowerCase() === low)
        ) {
          return {
            ok: false,
            error: 'Bu relay uç adresi uygulama havuzunda kullanılmıyor.',
          }
        }
        const disabledLow = new Set(
          get().disabledDefaultRelayUrls.map((x) => x.toLowerCase()),
        )
        if (
          DEFAULT_RELAY_URLS.some((d) => d.toLowerCase() === low) &&
          disabledLow.has(low)
        ) {
          return {
            ok: false,
            error:
              'Bu adres varsayılan relay’lerde kapalı. Ayarlar’dan işaretleyerek aç.',
          }
        }
        const inActiveDefaults = DEFAULT_RELAY_URLS.some(
          (d) => d.toLowerCase() === low && !disabledLow.has(low),
        )
        if (
          inActiveDefaults ||
          get().extraRelayUrls.some((e) => e.toLowerCase() === low)
        ) {
          return { ok: false, error: 'Bu relay zaten listede.' }
        }
        set((s) => ({
          extraRelayUrls: [...s.extraRelayUrls, normalized],
        }))
        return { ok: true }
      },

      removeRelayUrl: (url: string) => {
        const low = url.toLowerCase()
        set((s) => ({
          extraRelayUrls: s.extraRelayUrls.filter(
            (e) => e.toLowerCase() !== low,
          ),
        }))
      },

      resetExtraRelays: () => set({ extraRelayUrls: [] }),

      toggleDefaultRelay: (canonicalUrl: string) => {
        const canonical = DEFAULT_RELAY_URLS.find(
          (d) => d.toLowerCase() === canonicalUrl.toLowerCase(),
        )
        if (!canonical) return
        const low = canonical.toLowerCase()
        const cur = get().disabledDefaultRelayUrls
        const has = cur.some((d) => d.toLowerCase() === low)
        set({
          disabledDefaultRelayUrls: has
            ? cur.filter((d) => d.toLowerCase() !== low)
            : [...cur, canonical],
        })
      },

      enableAllDefaultRelays: () => set({ disabledDefaultRelayUrls: [] }),

      getEffectiveRelayUrls: () =>
        mergeRelayLists(
          get().extraRelayUrls,
          get().disabledDefaultRelayUrls,
        ),
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        extraRelayUrls: s.extraRelayUrls,
        disabledDefaultRelayUrls: s.disabledDefaultRelayUrls,
      }),
      version: 6,
      migrate: (persisted, fromVersion) => {
        const p = (persisted ?? {}) as {
          extraRelayUrls?: string[]
          disabledDefaultRelayUrls?: string[]
        }
        let extra = Array.isArray(p.extraRelayUrls) ? p.extraRelayUrls : []
        let disabled = Array.isArray(p.disabledDefaultRelayUrls)
          ? p.disabledDefaultRelayUrls
          : []
        if (fromVersion < 2) {
          extra = stripDeprecatedExtraRelays(extra)
        }
        if (fromVersion < 5) {
          disabled = mergeQuietDefaultsIntoDisabled(disabled)
        }
        if (fromVersion < 6) {
          ;({ extraRelayUrls: extra, disabledDefaultRelayUrls: disabled } =
            sanitizePersistedRelays(extra, disabled))
        }
        return { extraRelayUrls: extra, disabledDefaultRelayUrls: disabled }
      },
    },
  ),
)
