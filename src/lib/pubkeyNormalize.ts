/**
 * Nostr hex64 (pubkey veya olay id) — trim + küçük harf.
 * Boş veya yalnızca boşluk → `null`.
 */
function normalizeNostrHex64(raw: string | null | undefined): string | null {
  const t = typeof raw === 'string' ? raw.trim().toLowerCase() : ''
  return t.length > 0 ? t : null
}

/** NDK `getUser` / filtreler / `p` etiketi için hex pubkey. */
export const normalizePubkeyHex = normalizeNostrHex64

/** `e` etiketi, `fetchEvent`, önbellek anahtarı için olay id. */
export const normalizeEventIdHex = normalizeNostrHex64
