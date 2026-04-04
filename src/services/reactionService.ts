import type { NDKEvent } from '@nostr-dev-kit/ndk'
import { normalizeEventIdHex, normalizePubkeyHex } from '../lib/pubkeyNormalize'
import {
  ensureNdkConnected,
  explicitRelaySubscriptionOpts,
  getNdk,
} from './ndkService'

const ID_CHUNK = 12
const FETCH_LIMIT = 1500

/** NIP-25: yaygın “beğeni” içerikleri (tekrarlayan pubkey sayılır). */
export function isNostrLikeReaction(content: string): boolean {
  const t = content.trim()
  if (t === '-') return false
  return (
    t === '' ||
    t === '+' ||
    t === '❤️' ||
    t === '♡' ||
    t.toLowerCase() === 'like' ||
    t.toLowerCase() === 'love'
  )
}

/**
 * Verilen not id’leri için Kind 7 tepkilerinden benzersiz beğenen pubkey sayısı.
 */
export async function fetchLikeCountsForNoteIds(
  noteIds: string[],
): Promise<Record<string, number>> {
  const unique = [
    ...new Set(noteIds.map((id) => id.toLowerCase())),
  ].filter(Boolean)
  const result: Record<string, number> = {}
  for (const id of unique) result[id] = 0
  if (unique.length === 0) return result

  const ndk = getNdk()
  await ensureNdkConnected()
  const subOpts = { closeOnEose: true, ...explicitRelaySubscriptionOpts() }

  const byNote = new Map<string, Set<string>>()
  for (const id of unique) byNote.set(id, new Set())

  const chunks: string[][] = []
  for (let i = 0; i < unique.length; i += ID_CHUNK) {
    chunks.push(unique.slice(i, i + ID_CHUNK))
  }

  const sets = await Promise.all(
    chunks.map((chunk) =>
      ndk
        .guardrailOff('fetch-events-usage')
        .fetchEvents(
          { kinds: [7], '#e': chunk, limit: FETCH_LIMIT },
          subOpts,
        ),
    ),
  )

  for (const eventSet of sets) {
    for (const ev of eventSet) {
      if (!isNostrLikeReaction(ev.content)) continue
      const eid = ev.tags.find((t) => t[0] === 'e')?.[1]?.toLowerCase()
      if (!eid || !byNote.has(eid)) continue
      byNote.get(eid)!.add(ev.pubkey.toLowerCase())
    }
  }

  for (const id of unique) {
    result[id] = byNote.get(id)?.size ?? 0
  }
  return result
}

/**
 * NIP-18: Kind 6 / 16 repostlarda `e` etiketi hedef not id’si; benzersiz reposter sayısı.
 */
export async function fetchRepostCountsForNoteIds(
  noteIds: string[],
): Promise<Record<string, number>> {
  const unique = [
    ...new Set(noteIds.map((id) => id.toLowerCase())),
  ].filter(Boolean)
  const result: Record<string, number> = {}
  for (const id of unique) result[id] = 0
  if (unique.length === 0) return result

  const ndk = getNdk()
  await ensureNdkConnected()
  const subOpts = { closeOnEose: true, ...explicitRelaySubscriptionOpts() }

  const byNote = new Map<string, Set<string>>()
  for (const id of unique) byNote.set(id, new Set())

  const chunks: string[][] = []
  for (let i = 0; i < unique.length; i += ID_CHUNK) {
    chunks.push(unique.slice(i, i + ID_CHUNK))
  }

  const sets = await Promise.all(
    chunks.map((chunk) =>
      ndk
        .guardrailOff('fetch-events-usage')
        .fetchEvents(
          { kinds: [6, 16], '#e': chunk, limit: FETCH_LIMIT },
          subOpts,
        ),
    ),
  )

  for (const eventSet of sets) {
    for (const ev of eventSet) {
      const eid = ev.tags.find((t) => t[0] === 'e')?.[1]?.toLowerCase()
      if (!eid || !byNote.has(eid)) continue
      byNote.get(eid)!.add(ev.pubkey.toLowerCase())
    }
  }

  for (const id of unique) {
    result[id] = byNote.get(id)?.size ?? 0
  }
  return result
}

export type MyNoteEngagements = {
  likeEventByNoteId: Record<string, string>
  repostEventByNoteId: Record<string, string>
}

/**
 * Oturum pubkey’inin verilen notlara verdiği beğeni (Kind 7) ve repost (6/16) olay id’leri.
 */
export async function fetchMyEngagementsForNoteIds(
  noteIds: string[],
  myPubkeyHex: string,
): Promise<MyNoteEngagements> {
  const unique = [
    ...new Set(noteIds.map((id) => id.toLowerCase())),
  ].filter(Boolean)
  const myPk = normalizePubkeyHex(myPubkeyHex)
  if (unique.length === 0 || !myPk) {
    return { likeEventByNoteId: {}, repostEventByNoteId: {} }
  }

  const ndk = getNdk()
  await ensureNdkConnected()
  const subOpts = { closeOnEose: true, ...explicitRelaySubscriptionOpts() }
  const noteIdSet = new Set(unique)

  const chunks: string[][] = []
  for (let i = 0; i < unique.length; i += ID_CHUNK) {
    chunks.push(unique.slice(i, i + ID_CHUNK))
  }

  const likeSets = await Promise.all(
    chunks.map((chunk) =>
      ndk
        .guardrailOff('fetch-events-usage')
        .fetchEvents(
          {
            kinds: [7],
            authors: [myPk],
            '#e': chunk,
            limit: FETCH_LIMIT,
          },
          subOpts,
        ),
    ),
  )

  const repostSets = await Promise.all(
    chunks.map((chunk) =>
      ndk
        .guardrailOff('fetch-events-usage')
        .fetchEvents(
          {
            kinds: [6, 16],
            authors: [myPk],
            '#e': chunk,
            limit: FETCH_LIMIT,
          },
          subOpts,
        ),
    ),
  )

  const likeByNote = new Map<string, { id: string; at: number }>()
  const repostByNote = new Map<string, { id: string; at: number }>()

  for (const eventSet of likeSets) {
    for (const ev of eventSet) {
      if (!isNostrLikeReaction(ev.content)) continue
      const eid = ev.tags.find((t) => t[0] === 'e')?.[1]?.toLowerCase()
      if (!eid || !noteIdSet.has(eid)) continue
      const at = ev.created_at ?? 0
      const cur = likeByNote.get(eid)
      if (!cur || at >= cur.at) likeByNote.set(eid, { id: ev.id, at })
    }
  }

  for (const eventSet of repostSets) {
    for (const ev of eventSet) {
      const eid = ev.tags.find((t) => t[0] === 'e')?.[1]?.toLowerCase()
      if (!eid || !noteIdSet.has(eid)) continue
      const at = ev.created_at ?? 0
      const cur = repostByNote.get(eid)
      if (!cur || at >= cur.at) repostByNote.set(eid, { id: ev.id, at })
    }
  }

  const likeEventByNoteId: Record<string, string> = {}
  const repostEventByNoteId: Record<string, string> = {}
  for (const [noteId, v] of likeByNote) likeEventByNoteId[noteId] = v.id
  for (const [noteId, v] of repostByNote) repostEventByNoteId[noteId] = v.id

  return { likeEventByNoteId, repostEventByNoteId }
}

export async function fetchEventByIdForSigner(
  eventId: string,
): Promise<NDKEvent | null> {
  const id = normalizeEventIdHex(eventId)
  if (!id) return null
  const ndk = getNdk()
  await ensureNdkConnected()
  return ndk.fetchEvent(id, {
    closeOnEose: true,
    ...explicitRelaySubscriptionOpts(),
  })
}
