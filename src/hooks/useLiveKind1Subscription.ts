import type { NDKFilter } from '@nostr-dev-kit/ndk'
import { useEffect, useLayoutEffect, useRef } from 'react'
import type { FeedNote } from '../lib/feedUtils'
import { eventsToNotes } from '../lib/feedUtils'
import { normalizePubkeyHex } from '../lib/pubkeyNormalize'
import {
  ensureNdkConnected,
  explicitRelaySubscriptionOpts,
  getNdk,
} from '../services/ndkService'

export type LiveKind1Spec =
  | { type: 'authors'; authors: string[] }
  | { type: 'singleAuthor'; pubkeyHex: string }
  | { type: 'global' }

type UseLiveKind1SubscriptionOptions = {
  spec: LiveKind1Spec
  /** İçerik değişince abonelik yenilenir (ör. takip listesi). */
  specKey: string
  enabled: boolean
  onNote: (note: FeedNote) => void
}

/**
 * Kind 1 notları için sürekli abonelik (closeOnEose: false).
 */
export function useLiveKind1Subscription({
  spec,
  specKey,
  enabled,
  onNote,
}: UseLiveKind1SubscriptionOptions): void {
  const onNoteRef = useRef(onNote)
  const specRef = useRef(spec)

  useLayoutEffect(() => {
    onNoteRef.current = onNote
    specRef.current = spec
  })

  useEffect(() => {
    if (!enabled) return
    const s = specRef.current
    const since = Math.floor(Date.now() / 1000)
    let filter: NDKFilter
    if (s.type === 'authors') {
      const authors = [
        ...new Set(
          s.authors
            .map((a) => normalizePubkeyHex(a))
            .filter((x): x is string => Boolean(x)),
        ),
      ]
      if (authors.length === 0) return
      filter = { kinds: [1], authors, since }
    } else if (s.type === 'singleAuthor') {
      const pk = normalizePubkeyHex(s.pubkeyHex)
      if (!pk) return
      filter = { kinds: [1], authors: [pk], since }
    } else {
      filter = { kinds: [1], since }
    }

    let stopped = false
    let sub: { stop: () => void } | null = null

    void ensureNdkConnected().then(() => {
      if (stopped) return
      const ndk = getNdk()
      const subscription = ndk.subscribe(filter, {
        ...explicitRelaySubscriptionOpts(),
        closeOnEose: false,
        onEvent: (ev) => {
          const list = eventsToNotes([ev])
          const n = list[0]
          if (n) onNoteRef.current(n)
        },
      })
      sub = subscription
    })

    return () => {
      stopped = true
      sub?.stop()
    }
  }, [enabled, specKey])
}
