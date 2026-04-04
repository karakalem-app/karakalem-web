import type { NDKEvent } from '@nostr-dev-kit/ndk'

export type FeedNote = {
  id: string
  pubkey: string
  createdAt: number
  content: string
  /** NIP-10: doğrudan yanıt verilen üst Kind 1 olay id’si (hex). */
  replyParentEventId?: string
  /** `p` etiketinden üst yazar ipucu (gösterim için). */
  replyParentPubkey?: string
}

const HEX64 = /^[0-9a-fA-F]{64}$/

/**
 * Kind 1 `e` / `p` etiketlerinden üst not id’si (+ isteğe bağlı üst yazar).
 * NIP-10: `reply` imi, yoksa klasik çoklu `e` sırası.
 */
export function replyParentFromKind1Tags(
  tags: string[][] | undefined,
  noteAuthorPubkey: string,
  /** Bu notun kendi id’si; etiket hatasıyla kendine işaret varsa yok sayılır. */
  thisEventId?: string,
): { eventId: string; pubkeyHint?: string } | null {
  if (!tags?.length) return null
  const author = noteAuthorPubkey.toLowerCase()
  const selfId = thisEventId?.toLowerCase()

  const eTags = tags.filter(
    (t) => t[0] === 'e' && typeof t[1] === 'string' && HEX64.test(t[1]),
  )
  if (eTags.length === 0) return null

  let parentId: string | null = null
  const replyMarked = eTags.find((t) => t[3] === 'reply')
  if (replyMarked?.[1]) parentId = replyMarked[1].toLowerCase()
  else if (eTags.length >= 2 && eTags[1]?.[1])
    parentId = eTags[1]![1].toLowerCase()
  else if (eTags[0]?.[1]) parentId = eTags[0]![1].toLowerCase()

  if (!parentId) return null
  if (selfId && parentId === selfId) return null

  const pTags = tags
    .filter(
      (t) => t[0] === 'p' && typeof t[1] === 'string' && HEX64.test(t[1]),
    )
    .map((t) => t[1].toLowerCase())

  let pubkeyHint: string | undefined
  for (const pk of pTags) {
    if (pk !== author) {
      pubkeyHint = pk
      break
    }
  }
  if (!pubkeyHint && pTags.length > 0) pubkeyHint = pTags[0]

  return { eventId: parentId, pubkeyHint }
}

export type AuthorProfile = {
  display: string
  picture?: string
}

export function shortPubkey(pubkey: string): string {
  return `${pubkey.slice(0, 6)}…${pubkey.slice(-4)}`
}

/** Türkçe göreli zaman (yaklaşık). */
export function formatRelativeTime(createdAt: number): string {
  const now = Math.floor(Date.now() / 1000)
  const diff = Math.max(0, now - createdAt)
  if (diff < 60) return 'az önce'
  if (diff < 3600) return `${Math.floor(diff / 60)} dk`
  if (diff < 86400) return `${Math.floor(diff / 3600)} sa`
  if (diff < 604800) return `${Math.floor(diff / 86400)} gün`
  return new Date(createdAt * 1000).toLocaleDateString('tr-TR', {
    day: 'numeric',
    month: 'short',
  })
}

/** Kind 1 olayı tek gönderi satırına (boş içerik dahil). */
export function kind1EventToFeedNote(e: NDKEvent): FeedNote | null {
  if (e.kind !== 1) return null
  const id = e.id
  const pubkey = e.pubkey
  if (!id || !pubkey) return null
  const pk = pubkey.toLowerCase()
  const idNorm = id.toLowerCase()
  const parent = replyParentFromKind1Tags(e.tags, pk, idNorm)
  return {
    id: idNorm,
    pubkey: pk,
    createdAt: e.created_at ?? 0,
    content: e.content ?? '',
    ...(parent
      ? {
          replyParentEventId: parent.eventId,
          ...(parent.pubkeyHint
            ? { replyParentPubkey: parent.pubkeyHint }
            : {}),
        }
      : {}),
  }
}

export function eventsToNotes(events: Iterable<NDKEvent>): FeedNote[] {
  const list: FeedNote[] = []
  for (const e of events) {
    const id = e.id
    const pubkey = e.pubkey
    const createdAt = e.created_at ?? 0
    const content = e.content?.trim() ?? ''
    if (!id || !pubkey || !content) continue
    const pk = pubkey.toLowerCase()
    const idNorm = id.toLowerCase()
    const parent = replyParentFromKind1Tags(e.tags, pk, idNorm)
    list.push({
      id: idNorm,
      pubkey: pk,
      createdAt,
      content: e.content,
      ...(parent
        ? {
            replyParentEventId: parent.eventId,
            ...(parent.pubkeyHint
              ? { replyParentPubkey: parent.pubkeyHint }
              : {}),
          }
        : {}),
    })
  }
  list.sort((a, b) => b.createdAt - a.createdAt)
  return list
}

/**
 * Keşfet global akışında görünen Kind 1 “makine” gürültüsü (JSON swarm/gateway vb.).
 * Normal metin veya kod snippet’i nadir `{` ile başlayan içerikleri agresifçe elemez.
 */
export function isDiscoverNoiseKind1(content: string): boolean {
  const t = content.trim()
  if (!t.startsWith('{') || !t.endsWith('}')) return false
  try {
    const o = JSON.parse(t) as Record<string, unknown>
    if (!o || typeof o !== 'object') return false
    const typ = o.type
    if (typeof typ !== 'string') return false
    if (
      typ.includes('gateway') ||
      typ.includes('swarm') ||
      typ.includes('zone_') ||
      typ.includes('nvr') ||
      typ.includes('constitute')
    ) {
      return true
    }
    if (
      'requestId' in o ||
      'toDevicePk' in o ||
      'devicePk' in o ||
      'identityId' in o
    ) {
      return true
    }
  } catch {
    const head = t.slice(0, 400)
    if (
      /"type"\s*:\s*"(gateway|swarm|zone_|device)/i.test(head) ||
      /"requestId"\s*:/.test(head)
    ) {
      return true
    }
  }
  return false
}

/**
 * Keşfet için ek sezgisel süzme (yanlış pozitifleri az tut).
 * Takip akışında kullanılmaz; sadece global keşfet.
 */
export function isDiscoverSpamKind1(content: string): boolean {
  const t = content.trim()
  if (!t) return false

  const lower = t.toLowerCase()
  const needles = [
    'onlyfans.com',
    '/joinchat',
    't.me/+',
    'telegram.me/',
    'whatsapp.com/',
    'casino bonus',
    'double your crypto',
    'claim your prize',
    'airdrop ends',
    'free airdrop',
    'send 1 get 2',
    'investment platform',
    'binary options',
    'hot girls',
    'dating site',
  ]
  if (needles.some((x) => lower.includes(x))) return true

  if (/(.)\1{39,}/s.test(t)) return true

  const urls = t.match(/https?:\/\/[^\s)\]]+/gi) ?? []
  if (urls.length >= 3) {
    const head = urls[0]
    if (!head) return false
    const base = (u: string) => u.split('?')[0].split('#')[0].toLowerCase()
    const first = base(head)
    if (urls.every((u) => base(u) === first)) return true
  }

  const lines = t.split(/\r?\n/).filter((l) => l.trim())
  if (lines.length >= 12) {
    const shortRatio =
      lines.filter((l) => l.trim().length <= 22).length / lines.length
    const urlLineRatio =
      lines.filter((l) => /^https?:\/\//i.test(l.trim())).length /
      lines.length
    if (shortRatio > 0.85 && urlLineRatio > 0.65) return true
  }

  return false
}

export function shouldFilterDiscoverNote(
  note: FeedNote,
  mutedPubkeys: ReadonlySet<string>,
): boolean {
  const pk = note.pubkey.toLowerCase()
  if (mutedPubkeys.has(pk)) return true
  if (isDiscoverNoiseKind1(note.content)) return true
  if (isDiscoverSpamKind1(note.content)) return true
  return false
}

export function filterDiscoverNotes(
  notes: FeedNote[],
  mutedPubkeys?: ReadonlySet<string>,
): FeedNote[] {
  const m = mutedPubkeys ?? new Set<string>()
  return notes.filter((n) => !shouldFilterDiscoverNote(n, m))
}

/** Takip akışı: sadece yerel sessize alınan yazarlar. */
export function filterMutedNotes(
  notes: FeedNote[],
  mutedPubkeys: ReadonlySet<string>,
): FeedNote[] {
  return notes.filter((n) => !mutedPubkeys.has(n.pubkey.toLowerCase()))
}

export function chunkArray<T>(arr: T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < arr.length; i += size) {
    out.push(arr.slice(i, i + size))
  }
  return out
}
