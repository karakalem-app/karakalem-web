import { useEffect, useMemo, useState } from 'react'
import type { FeedNote } from '../lib/feedUtils'
import {
  fetchLikeCountsForNoteIds,
  fetchRepostCountsForNoteIds,
} from '../services/reactionService'

export type NoteEngagementCounts = {
  likeCounts: Record<string, number>
  repostCounts: Record<string, number>
}

/**
 * Görünen notlar için Kind 7 beğeni + Kind 6/16 repost sayılarını paralel yükler.
 */
export function useNoteEngagementCounts(
  notes: FeedNote[],
): NoteEngagementCounts {
  const [likeCounts, setLikeCounts] = useState<Record<string, number>>({})
  const [repostCounts, setRepostCounts] = useState<Record<string, number>>({})

  const key = useMemo(
    () => notes.map((n) => n.id).join('\n'),
    [notes],
  )

  useEffect(() => {
    if (!key) {
      queueMicrotask(() => {
        setLikeCounts({})
        setRepostCounts({})
      })
      return
    }

    const ids = key.split('\n').filter(Boolean)
    let cancelled = false

    void (async () => {
      try {
        const [likes, reposts] = await Promise.all([
          fetchLikeCountsForNoteIds(ids),
          fetchRepostCountsForNoteIds(ids),
        ])
        if (!cancelled) {
          setLikeCounts(likes)
          setRepostCounts(reposts)
        }
      } catch {
        if (!cancelled) {
          setLikeCounts({})
          setRepostCounts({})
        }
      }
    })()

    return () => {
      cancelled = true
    }
  }, [key])

  return { likeCounts, repostCounts }
}
