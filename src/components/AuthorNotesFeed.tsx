import { useCallback, useEffect, useRef, useState } from 'react'
import { useLiveKind1Subscription } from '../hooks/useLiveKind1Subscription'
import { useMyNoteEngagements } from '../hooks/useMyNoteEngagements'
import { useNoteEngagementCounts } from '../hooks/useNoteEngagementCounts'
import type { AuthorProfile, FeedNote } from '../lib/feedUtils'
import { eventsToNotes, shortPubkey } from '../lib/feedUtils'
import { normalizePubkeyHex } from '../lib/pubkeyNormalize'
import {
  ensureNdkConnected,
  explicitRelaySubscriptionOpts,
  getNdk,
  NDK_FETCH_TIMEOUT_MS,
  raceWithTimeout,
} from '../services/ndkService'
import type { ComposerReplyTarget } from '../lib/composerReply'
import { useSessionStore } from '../stores/sessionStore'
import { NoteCard } from './NoteCard'

const PAGE_SIZE = 20

type AuthorNotesFeedProps = {
  authorPubkeyHex: string
  /** Boş liste mesajı */
  emptyMessage?: string
  /** Not satırında takip düğmesi (başka kullanıcı profili için). */
  showFollowOnCards?: boolean
  /** Artırılınca liste ve üst profil özeti yeniden yüklenir. */
  refreshToken?: number
  onRetry?: () => void
  /** Profil sayfasında yanıt: router state yerine yerel composer (örn. `/profil`, `/p/npub`). */
  replyComposerPath?: string
  onReplyInPlace?: (target: ComposerReplyTarget) => void
}

/**
 * Tek bir yazarın Kind 1 gönderileri (profil ve /p/npub sayfaları).
 */
export function AuthorNotesFeed({
  authorPubkeyHex,
  emptyMessage = 'Henüz herkese açık bir gönderin yok.',
  showFollowOnCards = false,
  refreshToken = 0,
  onRetry,
  replyComposerPath,
  onReplyInPlace,
}: AuthorNotesFeedProps) {
  const pubkeyHex = useSessionStore((s) => s.pubkeyHex)
  const authorPk = normalizePubkeyHex(authorPubkeyHex) ?? ''

  const [notes, setNotes] = useState<FeedNote[]>([])
  const [profile, setProfile] = useState<AuthorProfile | undefined>(undefined)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(true)

  const { likeCounts, repostCounts } = useNoteEngagementCounts(notes)
  const myEng = useMyNoteEngagements(notes, pubkeyHex)

  const untilRef = useRef<number | undefined>(undefined)
  const loadLockRef = useRef(false)
  const sentinelRef = useRef<HTMLDivElement | null>(null)

  const fetchPage = useCallback(
    async (mode: 'initial' | 'more') => {
      if (!authorPk) {
        if (mode === 'initial') setNotes([])
        setHasMore(false)
        return
      }
      const ndk = getNdk()
      await ensureNdkConnected()

      const filter: {
        kinds: [number]
        authors: string[]
        limit: number
        until?: number
      } = {
        kinds: [1],
        authors: [authorPk],
        limit: PAGE_SIZE,
      }
      if (mode === 'more' && untilRef.current !== undefined) {
        filter.until = untilRef.current
      }

      const eventSet = await raceWithTimeout(
        ndk
          .guardrailOff('fetch-events-usage')
          .fetchEvents(filter, {
            closeOnEose: true,
            ...explicitRelaySubscriptionOpts(),
          }),
        NDK_FETCH_TIMEOUT_MS,
        'Gönderiler zaman aşımı.',
      )

      const batch = eventsToNotes(eventSet)

      if (batch.length === 0) {
        if (mode === 'initial') setNotes([])
        setHasMore(false)
        return
      }

      const oldest = batch[batch.length - 1]?.createdAt
      if (oldest !== undefined && oldest > 0) {
        untilRef.current = oldest - 1
      }

      if (batch.length < PAGE_SIZE) setHasMore(false)

      setNotes((prev) => {
        if (mode === 'initial') return batch
        const ids = new Set(prev.map((n) => n.id))
        const merged = [...prev]
        for (const n of batch) {
          if (!ids.has(n.id)) {
            ids.add(n.id)
            merged.push(n)
          }
        }
        merged.sort((a, b) => b.createdAt - a.createdAt)
        return merged
      })
    },
    [authorPk],
  )

  useEffect(() => {
    let cancelled = false
    untilRef.current = undefined
    setHasMore(true)

    async function loadMeta() {
      const ndk = getNdk()
      try {
        await ensureNdkConnected()
        const user = ndk.getUser({ pubkey: authorPk })
        const p = await raceWithTimeout(
          user.fetchProfile({
            closeOnEose: true,
            ...explicitRelaySubscriptionOpts(),
          }),
          NDK_FETCH_TIMEOUT_MS,
          'Profil zaman aşımı.',
        ).catch(() => null)
        if (cancelled || !p) return
        const display =
          (p.displayName && String(p.displayName).trim()) ||
          (p.name && String(p.name).trim()) ||
          shortPubkey(authorPk)
        setProfile({
          display,
          picture: p.picture || p.image,
        })
      } catch {
        if (!cancelled) {
          setProfile({ display: shortPubkey(authorPk) })
        }
      }
    }

    async function loadNotes() {
      setLoading(true)
      setError(null)
      try {
        await fetchPage('initial')
      } catch (e) {
        if (!cancelled) {
          setError(
            e instanceof Error ? e.message : 'Gönderiler yüklenemedi.',
          )
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void loadMeta()
    void loadNotes()

    return () => {
      cancelled = true
    }
  }, [authorPk, fetchPage, refreshToken])

  useLiveKind1Subscription({
    spec: { type: 'singleAuthor', pubkeyHex: authorPk },
    specKey: authorPk,
    enabled: Boolean(authorPk),
    onNote: (n) => {
      if (n.pubkey.toLowerCase() !== authorPk) return
      setNotes((prev) => {
        if (prev.some((x) => x.id === n.id)) return prev
        return [n, ...prev].sort((a, b) => b.createdAt - a.createdAt)
      })
    },
  })

  const loadMore = useCallback(async () => {
    if (!hasMore || loadLockRef.current || loading) return
    loadLockRef.current = true
    setLoadingMore(true)
    setError(null)
    try {
      await fetchPage('more')
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Daha fazla gönderi alınamadı.',
      )
    } finally {
      setLoadingMore(false)
      loadLockRef.current = false
    }
  }, [fetchPage, hasMore, loading])

  useEffect(() => {
    const el = sentinelRef.current
    const root = document.getElementById('app-main-scroll')
    if (!el || !root) return

    const io = new IntersectionObserver(
      (entries) => {
        const hit = entries.some((en) => en.isIntersecting)
        if (hit) void loadMore()
      },
      { root, rootMargin: '200px', threshold: 0 },
    )

    io.observe(el)
    return () => io.disconnect()
  }, [loadMore])

  if (loading) {
    return (
      <div className="flex justify-center py-10">
        <div
          className="h-6 w-6 animate-spin rounded-full border-2 border-gray-200 border-t-black"
          aria-hidden
        />
      </div>
    )
  }

  if (error && notes.length === 0) {
    return (
      <div className="px-4 py-12 text-center">
        <p className="text-sm text-gray-600">{error}</p>
        <button
          type="button"
          onClick={() =>
            onRetry ? onRetry() : window.location.reload()
          }
          className="mt-6 border border-black bg-white px-4 py-2 text-xs font-medium text-black"
        >
          Yeniden dene
        </button>
      </div>
    )
  }

  return (
    <div className="divide-y divide-gray-200">
      {notes.map((note) => (
        <NoteCard
          key={note.id}
          note={note}
          profile={profile}
          myPubkeyHex={pubkeyHex}
          showFollow={showFollowOnCards}
          showMuteAuthor={
            !pubkeyHex ||
            normalizePubkeyHex(authorPubkeyHex) !== normalizePubkeyHex(pubkeyHex)
          }
          showReply
          replyComposerPath={replyComposerPath}
          onReplyInPlace={onReplyInPlace}
          showActions={Boolean(pubkeyHex)}
          likeCount={likeCounts[note.id]}
          repostCount={repostCounts[note.id]}
          initialLikeEventId={myEng.likeEventByNoteId[note.id] ?? null}
          initialRepostEventId={myEng.repostEventByNoteId[note.id] ?? null}
        />
      ))}

      {notes.length === 0 && !error ? (
        <p className="py-10 text-center text-sm text-gray-500">{emptyMessage}</p>
      ) : null}

      {error && notes.length > 0 ? (
        <div className="border-t border-gray-100 px-4 py-4 text-center">
          <p className="text-xs text-gray-500">{error}</p>
          <button
            type="button"
            onClick={() =>
              onRetry ? onRetry() : window.location.reload()
            }
            className="mt-3 border border-gray-300 bg-white px-3 py-1.5 text-[11px] font-medium text-black"
          >
            Yeniden dene
          </button>
        </div>
      ) : null}

      <div ref={sentinelRef} className="h-px w-full" aria-hidden />

      {loadingMore ? (
        <div className="flex justify-center py-4">
          <div
            className="h-5 w-5 animate-spin rounded-full border-2 border-gray-200 border-t-black"
            aria-hidden
          />
        </div>
      ) : null}

      {!hasMore && notes.length > 0 ? (
        <p className="pb-6 pt-1 text-center text-xs text-gray-400">
          Tüm gönderiler yüklendi
        </p>
      ) : null}
    </div>
  )
}
