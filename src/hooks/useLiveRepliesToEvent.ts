import { useEffect, useLayoutEffect, useRef } from 'react'
import type { FeedNote } from '../lib/feedUtils'
import { kind1EventToFeedNote } from '../lib/feedUtils'
import { normalizeEventIdHex } from '../lib/pubkeyNormalize'
import {
  ensureNdkConnected,
  explicitRelaySubscriptionOpts,
  getNdk,
} from '../services/ndkService'

type Options = {
  rootEventId: string | null
  enabled: boolean
  onReply: (note: FeedNote) => void
}

/**
 * Belirli bir olay id’sine `e` etiketiyle bağlanan yeni Kind 1 yanıtları (canlı).
 */
export function useLiveRepliesToEvent({
  rootEventId,
  enabled,
  onReply,
}: Options): void {
  const onReplyRef = useRef(onReply)
  useLayoutEffect(() => {
    onReplyRef.current = onReply
  })

  useEffect(() => {
    if (!enabled || !rootEventId) return

    const root = normalizeEventIdHex(rootEventId)
    if (!root) return
    const since = Math.floor(Date.now() / 1000)
    let stopped = false
    let sub: { stop: () => void } | null = null

    void ensureNdkConnected().then(() => {
      if (stopped) return
      const ndk = getNdk()
      const subscription = ndk.subscribe(
        { kinds: [1], '#e': [root], since },
        {
          ...explicitRelaySubscriptionOpts(),
          closeOnEose: false,
          onEvent: (ev) => {
            if (!ev.id || ev.id.toLowerCase() === root) return
            const refsRoot = ev.tags.some(
              (t) => t[0] === 'e' && t[1]?.toLowerCase() === root,
            )
            if (!refsRoot) return
            const n = kind1EventToFeedNote(ev)
            if (n) onReplyRef.current(n)
          },
        },
      )
      if (stopped) {
        subscription.stop()
        return
      }
      sub = subscription
    })

    return () => {
      stopped = true
      sub?.stop()
    }
  }, [enabled, rootEventId])
}
