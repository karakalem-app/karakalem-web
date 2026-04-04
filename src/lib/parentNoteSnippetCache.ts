import { normalizeEventIdHex } from './pubkeyNormalize'

/** Kart + Composer önizlemesi için ortak kısaltma (önbellek ile uyumlu). */
export const PARENT_SNIPPET_MAX_LEN = 260

export function parentNoteSnippetFromContent(
  raw: string,
  maxLen: number = PARENT_SNIPPET_MAX_LEN,
): string {
  const t = raw.trim()
  return t.length > maxLen ? `${t.slice(0, maxLen).trimEnd()}…` : t
}

/**
 * Üst not snippet’leri — aynı kartın tekrar mount / çoklu yanıtta relay yükünü azaltır.
 */
type CacheEntry =
  | { kind: 'ok'; snippet: string; at: number }
  | { kind: 'missing'; at: number }

const cache = new Map<string, CacheEntry>()
const TTL_MS = 5 * 60 * 1000
const MAX_KEYS = 400

function pruneExpired() {
  const now = Date.now()
  for (const [k, v] of cache) {
    if (now - v.at > TTL_MS) cache.delete(k)
  }
}

function trimSize() {
  while (cache.size > MAX_KEYS) {
    const k = cache.keys().next().value
    if (k) cache.delete(k)
    else break
  }
}

export function readParentSnippetCache(
  eventId: string,
): 'miss' | { kind: 'ok'; snippet: string } | { kind: 'missing' } {
  pruneExpired()
  const k = normalizeEventIdHex(eventId)
  if (!k) return 'miss'
  const e = cache.get(k)
  if (!e) return 'miss'
  if (Date.now() - e.at > TTL_MS) {
    cache.delete(k)
    return 'miss'
  }
  if (e.kind === 'ok') return { kind: 'ok', snippet: e.snippet }
  return { kind: 'missing' }
}

export function writeParentSnippetCacheOk(eventId: string, snippet: string) {
  const k = normalizeEventIdHex(eventId)
  if (!k) return
  trimSize()
  cache.set(k, { kind: 'ok', snippet, at: Date.now() })
}

export function writeParentSnippetCacheMissing(eventId: string) {
  const k = normalizeEventIdHex(eventId)
  if (!k) return
  trimSize()
  cache.set(k, { kind: 'missing', at: Date.now() })
}
