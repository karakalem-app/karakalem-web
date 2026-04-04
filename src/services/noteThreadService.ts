import type { FeedNote } from '../lib/feedUtils'
import { kind1EventToFeedNote } from '../lib/feedUtils'
import { normalizeEventIdHex } from '../lib/pubkeyNormalize'
import {
  ensureNdkConnected,
  explicitRelaySubscriptionOpts,
  getNdk,
} from './ndkService'

/**
 * `e` etiketiyle bu olayı referans veren Kind 1 notları (yaklaşık yanıt listesi).
 */
export async function fetchKind1RepliesToEventId(
  targetEventId: string,
): Promise<FeedNote[]> {
  const id = normalizeEventIdHex(targetEventId)
  if (!id) return []
  const ndk = getNdk()
  await ensureNdkConnected()

  const eventSet = await ndk
    .guardrailOff('fetch-events-usage')
    .fetchEvents(
      { kinds: [1], '#e': [id], limit: 200 },
      { closeOnEose: true, ...explicitRelaySubscriptionOpts() },
    )

  const out: FeedNote[] = []
  for (const ev of eventSet) {
    if (!ev.id || ev.id.toLowerCase() === id) continue
    const refsThis = ev.tags.some(
      (t) => t[0] === 'e' && t[1]?.toLowerCase() === id,
    )
    if (!refsThis) continue
    const n = kind1EventToFeedNote(ev)
    if (n) out.push(n)
  }
  out.sort((a, b) => a.createdAt - b.createdAt)
  return out
}
