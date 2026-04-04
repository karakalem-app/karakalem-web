import { useEffect, useMemo, useState } from 'react'
import type { FeedNote } from '../lib/feedUtils'
import { normalizePubkeyHex } from '../lib/pubkeyNormalize'
import {
  fetchMyEngagementsForNoteIds,
  type MyNoteEngagements,
} from '../services/reactionService'

const empty: MyNoteEngagements = {
  likeEventByNoteId: {},
  repostEventByNoteId: {},
}

/**
 * Görünen notlar için oturum kullanıcısının mevcut beğeni / repost olay id’leri.
 */
export function useMyNoteEngagements(
  notes: FeedNote[],
  myPubkeyHex: string | null | undefined,
): MyNoteEngagements {
  const key = useMemo(
    () => notes.map((n) => n.id).join('\n'),
    [notes],
  )

  const [data, setData] = useState<MyNoteEngagements>(empty)

  useEffect(() => {
    const myPk = normalizePubkeyHex(myPubkeyHex)
    if (!myPk || !key) {
      queueMicrotask(() => setData(empty))
      return
    }

    const ids = key.split('\n').filter(Boolean)
    let cancelled = false

    void (async () => {
      try {
        const next = await fetchMyEngagementsForNoteIds(ids, myPk)
        if (!cancelled) setData(next)
      } catch {
        if (!cancelled) setData(empty)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [key, myPubkeyHex])

  return data
}
