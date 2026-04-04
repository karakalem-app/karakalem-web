import type { NDKEvent } from '@nostr-dev-kit/ndk'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveKind1Subscription } from '../hooks/useLiveKind1Subscription'
import { useMyNoteEngagements } from '../hooks/useMyNoteEngagements'
import { useNoteEngagementCounts } from '../hooks/useNoteEngagementCounts'
import { PROFILE_KIND0_FETCH_CONCURRENCY } from '../config/profileFetchConcurrency'
import { AsyncSemaphore } from '../lib/asyncSemaphore'
import type { AuthorProfile, FeedNote } from '../lib/feedUtils'
import {
  chunkArray,
  eventsToNotes,
  filterMutedNotes,
  shortPubkey,
} from '../lib/feedUtils'
import {
  ensureNdkConnected,
  explicitRelaySubscriptionOpts,
  getNdk,
  NDK_FETCH_TIMEOUT_MS,
  raceWithTimeout,
} from '../services/ndkService'
import {
  getViewerPubkeyHexFromSession,
  useViewerPubkeyHex,
} from '../lib/sessionViewer'
import { useFollowsStore } from '../stores/followsStore'
import { useMutedStore } from '../stores/mutedStore'
import type { ComposerReplyTarget } from '../lib/composerReply'
import { NoteCard } from './NoteCard'

const PAGE_SIZE = 25
const AUTHORS_CHUNK = 20
const PROFILE_TIMEOUT_MS = 7000

type HomeFeedProps = {
  refreshToken?: number
  /** Boş akış hata ekranında tam sayfa yenileme yerine (örn. `bumpFeed`) */
  onRetry?: () => void
  /** Ana sayfada (/ana) yanıtla: router state yerine doğrudan composer hedefi */
  onReplyInPlace?: (target: ComposerReplyTarget) => void
}

/**
 * Takip edilen pubkey’lerin Kind 1 notları. Relay başına yazar limiti için
 * yazar listesi parçalara bölünüp sonuçlar birleştirilir.
 */
export function HomeFeed({
  refreshToken = 0,
  onRetry,
  onReplyInPlace,
}: HomeFeedProps) {
  const following = useFollowsStore((s) => s.following)
  const viewerPubkeyHex = useViewerPubkeyHex()
  const mutedPubkeys = useMutedStore((s) => s.mutedPubkeys)
  const mutedSet = useMemo(
    () => new Set(mutedPubkeys.map((p) => p.toLowerCase())),
    [mutedPubkeys],
  )

  const [notes, setNotes] = useState<FeedNote[]>([])
  const [profiles, setProfiles] = useState<Record<string, AuthorProfile>>({})
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(true)

  const visibleNotes = useMemo(
    () => filterMutedNotes(notes, mutedSet),
    [notes, mutedSet],
  )

  const { likeCounts, repostCounts } = useNoteEngagementCounts(visibleNotes)
  const myEng = useMyNoteEngagements(visibleNotes, viewerPubkeyHex)

  const untilRef = useRef<number | undefined>(undefined)
  const profilesLoadingRef = useRef<Set<string>>(new Set())
  const profilesCacheRef = useRef<Record<string, AuthorProfile>>({})
  const profileSemRef = useRef(
    new AsyncSemaphore(PROFILE_KIND0_FETCH_CONCURRENCY),
  )
  const loadLockRef = useRef(false)
  const sentinelRef = useRef<HTMLDivElement | null>(null)

  /** Kendi notların da ana akışta görünsün (çoğu kullanıcı kendini takip etmez). */
  const feedAuthors = useMemo(() => {
    const s = new Set(following.map((p) => p.toLowerCase()))
    if (viewerPubkeyHex) s.add(viewerPubkeyHex.toLowerCase())
    return [...s]
  }, [following, viewerPubkeyHex])

  const feedAuthorsKey = feedAuthors.join(',')

  const queueProfiles = useCallback((pubkeys: string[]) => {
    const ndk = getNdk()
    const sem = profileSemRef.current
    for (const pk of pubkeys) {
      if (profilesCacheRef.current[pk] || profilesLoadingRef.current.has(pk))
        continue
      profilesLoadingRef.current.add(pk)
      void sem.run(async () => {
        try {
          const user = ndk.getUser({ pubkey: pk })
          const p = await Promise.race([
            user.fetchProfile({
              closeOnEose: true,
              ...explicitRelaySubscriptionOpts(),
            }),
            new Promise<null>((resolve) =>
              setTimeout(() => resolve(null), PROFILE_TIMEOUT_MS),
            ),
          ])
          if (!p) return
          const display =
            (p.displayName && String(p.displayName).trim()) ||
            (p.name && String(p.name).trim()) ||
            shortPubkey(pk)
          const picture = p.picture || p.image
          setProfiles((prev) => {
            if (prev[pk]) return prev
            const next = { ...prev, [pk]: { display, picture } }
            profilesCacheRef.current = next
            return next
          })
        } catch {
          setProfiles((prev) => {
            if (prev[pk]) return prev
            const next = {
              ...prev,
              [pk]: { display: shortPubkey(pk) },
            }
            profilesCacheRef.current = next
            return next
          })
        } finally {
          profilesLoadingRef.current.delete(pk)
        }
      })
    }
  }, [])

  const fetchPage = useCallback(
    async (mode: 'initial' | 'more') => {
      if (feedAuthors.length === 0) {
        setNotes([])
        setHasMore(false)
        return
      }

      const ndk = getNdk()
      await ensureNdkConnected()

      const until =
        mode === 'more' ? untilRef.current : undefined

      const authorChunks = chunkArray(feedAuthors, AUTHORS_CHUNK)
      const merged = new Map<string, NDKEvent>()

      for (const authors of authorChunks) {
        const filter: {
          kinds: [number]
          authors: string[]
          limit: number
          until?: number
        } = {
          kinds: [1],
          authors,
          limit: PAGE_SIZE,
        }
        if (until !== undefined) filter.until = until

        const eventSet = await raceWithTimeout(
          ndk
            .guardrailOff('fetch-events-usage')
            .fetchEvents(filter, {
              closeOnEose: true,
              ...explicitRelaySubscriptionOpts(),
            }),
          NDK_FETCH_TIMEOUT_MS,
          'Akış zaman aşımı.',
        )

        for (const ev of eventSet) {
          if (ev.id) merged.set(ev.id.toLowerCase(), ev)
        }
      }

      const batch = eventsToNotes(merged.values())
      queueProfiles([...new Set(batch.map((n) => n.pubkey))])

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
        const out = [...prev]
        for (const n of batch) {
          if (!ids.has(n.id)) {
            ids.add(n.id)
            out.push(n)
          }
        }
        out.sort((a, b) => b.createdAt - a.createdAt)
        return out
      })
    },
    [feedAuthors, queueProfiles],
  )

  useEffect(() => {
    let cancelled = false
    untilRef.current = undefined
    setHasMore(true)

    async function initial() {
      if (feedAuthors.length === 0) {
        setNotes([])
        setLoading(false)
        setError(null)
        return
      }

      setLoading(true)
      setError(null)
      try {
        await fetchPage('initial')
      } catch (e) {
        if (!cancelled) {
          setError(
            e instanceof Error ? e.message : 'Akış yüklenemedi.',
          )
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void initial()
    return () => {
      cancelled = true
    }
  }, [fetchPage, feedAuthorsKey, feedAuthors.length, refreshToken])

  useLiveKind1Subscription({
    spec: {
      type: 'authors',
      authors: feedAuthors,
    },
    specKey: feedAuthorsKey,
    enabled: feedAuthors.length > 0,
    onNote: (n) => {
      const muted = new Set(
        useMutedStore.getState().mutedPubkeys.map((p) => p.toLowerCase()),
      )
      if (muted.has(n.pubkey.toLowerCase())) return
      const allowed = new Set(
        useFollowsStore
          .getState()
          .following.map((p) => p.toLowerCase()),
      )
      const self = getViewerPubkeyHexFromSession()?.toLowerCase()
      if (self) allowed.add(self)
      if (!allowed.has(n.pubkey.toLowerCase())) return
      setNotes((prev) => {
        if (prev.some((x) => x.id === n.id)) return prev
        return [n, ...prev].sort((a, b) => b.createdAt - a.createdAt)
      })
      queueProfiles([n.pubkey])
    },
  })

  const loadMore = useCallback(async () => {
    if (
      feedAuthors.length === 0 ||
      !hasMore ||
      loadLockRef.current ||
      loading
    )
      return
    loadLockRef.current = true
    setLoadingMore(true)
    setError(null)
    try {
      await fetchPage('more')
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Daha fazla not alınamadı.',
      )
    } finally {
      setLoadingMore(false)
      loadLockRef.current = false
    }
  }, [fetchPage, feedAuthors.length, hasMore, loading])

  useEffect(() => {
    const el = sentinelRef.current
    const root = document.getElementById('app-main-scroll')
    if (!el || !root) return

    const io = new IntersectionObserver(
      (entries) => {
        const hit = entries.some((en) => en.isIntersecting)
        if (hit) void loadMore()
      },
      { root, rootMargin: '280px', threshold: 0 },
    )

    io.observe(el)
    return () => io.disconnect()
  }, [loadMore])

  if (feedAuthors.length === 0) {
    return (
      <div className="px-4 py-16 text-center">
        <p className="text-sm leading-relaxed text-gray-600">
          Henüz kimseyi takip etmiyorsun. Keşfet’te bir yazarın yanındaki
          &quot;Takip et&quot; ile listene ekle.
        </p>
        <Link
          to="/kesfet"
          className="mt-6 inline-block border border-black bg-black px-5 py-2 text-xs font-medium uppercase tracking-wide text-white"
        >
          Keşfet’e git
        </Link>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center gap-3 px-4 py-16">
        <div
          className="h-8 w-8 animate-spin rounded-full border-2 border-gray-200 border-t-black"
          aria-hidden
        />
        <p className="text-xs text-gray-500">Akış yükleniyor…</p>
      </div>
    )
  }

  if (error && visibleNotes.length === 0 && notes.length === 0) {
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
      {visibleNotes.map((note) => (
        <NoteCard
          key={note.id}
          note={note}
          profile={profiles[note.pubkey]}
          myPubkeyHex={viewerPubkeyHex}
          showFollow={false}
          showMuteAuthor
          showReply
          onReplyInPlace={onReplyInPlace}
          showActions
          likeCount={likeCounts[note.id]}
          repostCount={repostCounts[note.id]}
          initialLikeEventId={myEng.likeEventByNoteId[note.id] ?? null}
          initialRepostEventId={myEng.repostEventByNoteId[note.id] ?? null}
        />
      ))}

      {!loading && visibleNotes.length === 0 && notes.length === 0 && !error ? (
        <p className="px-4 py-16 text-center text-sm text-gray-500">
          Takip ettiklerinden henüz not gelmedi.
        </p>
      ) : null}
      {!loading &&
      visibleNotes.length === 0 &&
      notes.length > 0 &&
      !error ? (
        <p className="px-4 py-16 text-center text-sm text-gray-500">
          Gösterilecek not yok — gizlediğin yazarların gönderileri listelenmez. Ayarlar’dan
          geri alabilirsin.
        </p>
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
        <div className="flex justify-center py-6">
          <div
            className="h-6 w-6 animate-spin rounded-full border-2 border-gray-200 border-t-black"
            aria-hidden
          />
        </div>
      ) : null}

      {!hasMore && visibleNotes.length > 0 ? (
        <p className="pb-8 pt-2 text-center text-xs text-gray-400">
          Şimdilik en eski notlara ulaşıldı
        </p>
      ) : null}
    </div>
  )
}
