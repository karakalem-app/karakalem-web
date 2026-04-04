import { normalizePubkeyHex } from '../lib/pubkeyNormalize'
import { useFollowsStore } from '../stores/followsStore'
import {
  ensureNdkConnected,
  explicitRelaySubscriptionOpts,
  getNdk,
} from './ndkService'

/**
 * Relay’lerden son Kind 3 contact listesini okuyup yerel takip listesiyle birleştirir (birleşim kümesi).
 * Açılışta bir kez çağrılması yeterli; ağ yoksa sessizce çıkar.
 */
export async function mergeKind3FollowsFromRelay(
  pubkeyHex: string,
): Promise<void> {
  const pk = normalizePubkeyHex(pubkeyHex)
  if (!pk) return

  try {
    const ndk = getNdk()
    await ensureNdkConnected()
    const set = await ndk
      .guardrailOff('fetch-events-usage')
      .fetchEvents(
        { kinds: [3], authors: [pk], limit: 40 },
        { closeOnEose: true, ...explicitRelaySubscriptionOpts() },
      )
    if (set.size === 0) return

    const latest = [...set].reduce((a, b) =>
      (b.created_at ?? 0) > (a.created_at ?? 0) ? b : a,
    )

    const fromRelay = new Set<string>()
    for (const t of latest.tags) {
      if (t[0] === 'p' && t[1]) {
        const contactPk = normalizePubkeyHex(String(t[1]))
        if (contactPk) fromRelay.add(contactPk)
      }
    }
    if (fromRelay.size === 0) return

    const local = useFollowsStore.getState().following
    const merged = [...new Set([...local, ...fromRelay])]
    useFollowsStore.setState({ following: merged })
  } catch {
    /* relay kapalı */
  }
}
