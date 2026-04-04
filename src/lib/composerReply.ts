/** Kart / router state → Composer yanıt hedefi. */
export type ComposerReplyTarget = {
  id: string
  pubkey: string
  /** Üst not metni (kısaltılmış); yoksa relay’den çekilir. */
  preview?: string
  /** Üst yazar görünen adı (profil veya kısa pubkey). */
  authorName?: string
}

const HEX64 = /^[0-9a-f]{64}$/i

function isNostrHex64String(s: string): boolean {
  const t = s.trim().toLowerCase()
  return t.length === 64 && HEX64.test(t)
}

/** `location.state` / depolanan taslaklardan gelen nesneler için güvenli daraltma. */
export function isComposerReplyTarget(v: unknown): v is ComposerReplyTarget {
  if (!v || typeof v !== 'object') return false
  const o = v as Record<string, unknown>
  if (typeof o.id !== 'string' || typeof o.pubkey !== 'string') return false
  if (!isNostrHex64String(o.id) || !isNostrHex64String(o.pubkey)) return false
  if (o.preview !== undefined && typeof o.preview !== 'string') return false
  if (o.authorName !== undefined && typeof o.authorName !== 'string') return false
  return true
}
