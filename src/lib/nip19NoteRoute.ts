import { nip19 } from 'nostr-tools'

export type DecodedNotePointer = {
  id: string
  relayHints: string[]
}

/** URL parametresindeki `note1…` veya `nevent1…` → olay id + relay ipuçları. */
export function decodeNoteOrNeventFromRoute(
  raw: string | undefined,
): DecodedNotePointer | null {
  if (!raw) return null
  try {
    const normalized = decodeURIComponent(raw)
    const d = nip19.decode(normalized)
    if (d.type === 'note' && typeof d.data === 'string') {
      const id = d.data.toLowerCase()
      if (!/^[0-9a-f]{64}$/.test(id)) return null
      return { id, relayHints: [] }
    }
    if (d.type === 'nevent' && d.data && typeof d.data === 'object') {
      const ep = d.data as { id?: string; relays?: string[] }
      if (!ep.id || !/^[0-9a-f]{64}$/i.test(ep.id)) return null
      return {
        id: ep.id.toLowerCase(),
        relayHints: Array.isArray(ep.relays)
          ? ep.relays.filter(
              (r): r is string => typeof r === 'string' && r.trim().length > 0,
            )
          : [],
      }
    }
    return null
  } catch {
    return null
  }
}
