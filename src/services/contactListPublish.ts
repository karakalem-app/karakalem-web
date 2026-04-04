import { NDKEvent } from '@nostr-dev-kit/ndk'
import { normalizePubkeyHex } from '../lib/pubkeyNormalize'
import { ensureNdkConnected, getNdk } from './ndkService'

/**
 * NIP-02: Kind 3 contact listesini mevcut takip listesiyle relay’lere yazar.
 * Başarısız olsa bile yerel Zustand listesi kaynak kabul edilir.
 */
export async function publishKind3ContactList(
  followingPubkeys: readonly string[],
): Promise<void> {
  try {
    const ndk = getNdk()
    ndk.assertSigner()
    await ensureNdkConnected()
    const ev = new NDKEvent(ndk, { kind: 3, content: '' })
    for (const pk of followingPubkeys) {
      const t = normalizePubkeyHex(pk)
      if (t) ev.tags.push(['p', t])
    }
    await ev.publish()
  } catch {
    /* relay / imza: sessiz */
  }
}
