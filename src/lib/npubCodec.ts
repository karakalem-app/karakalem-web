import { nip19 } from 'nostr-tools'

/** URL’deki npub parametresini hex pubkey’e çevirir (NIP-19). */
export function decodeNpubFromRoute(raw: string | undefined): string | null {
  if (!raw) return null
  try {
    const normalized = decodeURIComponent(raw)
    const d = nip19.decode(normalized)
    if (d.type !== 'npub' || typeof d.data !== 'string') return null
    if (!/^[0-9a-f]{64}$/i.test(d.data)) return null
    return d.data.toLowerCase()
  } catch {
    return null
  }
}

/** `/p/...` rotası için npub dizesi. */
export function npubRoutePath(hexPubkey: string): string {
  return `/p/${nip19.npubEncode(hexPubkey)}`
}

export type DecodedNprofile = {
  pubkey: string
  relayHints: string[]
}

/**
 * Ayarlar / elle giriş: npub, nprofile, 64 hex veya `nostr:npub1…` biçimi.
 */
export function decodePubkeyFromUserInput(raw: string): string | null {
  let s = raw.trim()
  if (!s) return null
  const lower = s.toLowerCase()
  if (lower.startsWith('nostr:')) {
    s = s.slice('nostr:'.length).trim()
  }
  if (/^[0-9a-fA-F]{64}$/.test(s)) return s.toLowerCase()
  try {
    const d = nip19.decode(s)
    if (d.type === 'npub' && typeof d.data === 'string') {
      if (!/^[0-9a-f]{64}$/i.test(d.data)) return null
      return d.data.toLowerCase()
    }
    if (d.type === 'nprofile' && d.data && typeof d.data === 'object') {
      const pubkey = (d.data as { pubkey?: string }).pubkey
      if (!pubkey || !/^[0-9a-f]{64}$/i.test(pubkey)) return null
      return pubkey.toLowerCase()
    }
  } catch {
    return null
  }
  return null
}

/** URL’deki nprofile (NIP-19) → hex pubkey + relay ipuçları. */
export function decodeNprofileFromRoute(
  raw: string | undefined,
): DecodedNprofile | null {
  if (!raw) return null
  try {
    const normalized = decodeURIComponent(raw)
    const d = nip19.decode(normalized)
    if (d.type !== 'nprofile' || !d.data || typeof d.data !== 'object')
      return null
    const pubkey = (d.data as { pubkey?: string }).pubkey
    if (!pubkey || !/^[0-9a-f]{64}$/i.test(pubkey)) return null
    const relays = (d.data as { relays?: string[] }).relays
    return {
      pubkey: pubkey.toLowerCase(),
      relayHints: Array.isArray(relays)
        ? relays.filter((r) => typeof r === 'string' && r.trim().length > 0)
        : [],
    }
  } catch {
    return null
  }
}
