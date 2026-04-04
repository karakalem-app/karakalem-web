import type { NDKEvent } from '@nostr-dev-kit/ndk'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLiveKind1Subscription } from '../hooks/useLiveKind1Subscription'
import { useMyNoteEngagements } from '../hooks/useMyNoteEngagements'
import { useNoteEngagementCounts } from '../hooks/useNoteEngagementCounts'
import { PROFILE_KIND0_FETCH_CONCURRENCY } from '../config/profileFetchConcurrency'
import { AsyncSemaphore } from '../lib/asyncSemaphore'
import type { AuthorProfile, FeedNote } from '../lib/feedUtils'
import {
  eventsToNotes,
  filterDiscoverNotes,
  shouldFilterDiscoverNote,
  shortPubkey,
} from '../lib/feedUtils'
import {
  ensureNdkConnected,
  explicitRelaySubscriptionOpts,
  getNdk,
  NDK_DISCOVER_GLOBAL_FETCH_MS,
  raceWithTimeout,
} from '../services/ndkService'
import { normalizePubkeyHex } from '../lib/pubkeyNormalize'
import { useViewerPubkeyHex } from '../lib/sessionViewer'
import { useMutedStore } from '../stores/mutedStore'
import type { ComposerReplyTarget } from '../lib/composerReply'
import { NoteCard } from './NoteCard'

const PAGE_SIZE = 25
const PROFILE_TIMEOUT_MS = 7000
/** Global keşfet sorgusunu son N günle sınırla — indeks relay’de tarama süresini düşürür. */
const DISCOVER_WINDOW_SEC = 7 * 24 * 60 * 60
const MY_NOTES_FETCH_MS = 18_000

/**
 * İndeks relay’lerinden Kind 1 notları çeker; yazar Kind 0 profillerini NDK ile doldurur.
 * Monokrom liste + sonsuz kaydırma (until sayfalama).
 */
type DiscoverFeedProps = {
  refreshToken?: number
  onRetry?: () => void
  onReplyInPlace?: (target: ComposerReplyTarget) => void
}

export function DiscoverFeed({
  refreshToken = 0,
  onRetry,
  onReplyInPlace,
}: DiscoverFeedProps) {
  const viewerPubkeyHex = useViewerPubkeyHex()
  const viewerPk = useMemo(
    () => normalizePubkeyHex(viewerPubkeyHex),
    [viewerPubkeyHex],
  )
  const mutedPubkeys = useMutedStore((s) => s.mutedPubkeys)
  const mutedSet = useMemo(
    () => new Set(mutedPubkeys.map((p) => p.toLowerCase())),
    [mutedPubkeys],
  )
  const mutedRef = useRef(mutedSet)
  mutedRef.current = mutedSet

  const [notes, setNotes] = useState<FeedNote[]>([])
  const [profiles, setProfiles] = useState<Record<string, AuthorProfile>>({})
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(true)

  const visibleNotes = useMemo(
    () => notes.filter((n) => !shouldFilterDiscoverNote(n, mutedSet)),
    [notes, mutedSet],
  )

  const { likeCounts, repostCounts } = useNoteEngagementCounts(visibleNotes)
  const myEng = useMyNoteEngagements(visibleNotes, viewerPubkeyHex)

  const untilRef = useRef<number | undefined>(undefined)
  /** Canlı akışta çok eski notları (bazı relay önbellekleri) ele. */
  const liveSinceRef = useRef(Math.floor(Date.now() / 1000))
  const profilesLoadingRef = useRef<Set<string>>(new Set())
  const profilesCacheRef = useRef<Record<string, AuthorProfile>>({})
  const profileSemRef = useRef(
    new AsyncSemaphore(PROFILE_KIND0_FETCH_CONCURRENCY),
  )
  const loadLockRef = useRef(false)
  const sentinelRef = useRef<HTMLDivElement | null>(null)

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
            const next = { ...prev, [pk]: { display: shortPubkey(pk) } }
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
      const ndk = getNdk()
      await ensureNdkConnected()

      const nowSec = Math.floor(Date.now() / 1000)
      const sinceFloor = nowSec - DISCOVER_WINDOW_SEC

      const globalFilter: {
        kinds: [number]
        limit: number
        since: number
        until?: number
      } = {
        kinds: [1],
        limit: PAGE_SIZE,
        since: sinceFloor,
      }
      if (mode === 'more' && untilRef.current !== undefined) {
        globalFilter.until = untilRef.current
      }

      const byId = new Map<string, NDKEvent>()

      if (mode === 'initial' && viewerPk) {
        try {
          const mine = await raceWithTimeout(
            ndk
              .guardrailOff('fetch-events-usage')
              .fetchEvents(
                {
                  kinds: [1],
                  authors: [viewerPk],
                  limit: 30,
                  since: sinceFloor,
                },
                {
                  closeOnEose: true,
                  ...explicitRelaySubscriptionOpts(),
                },
              ),
            MY_NOTES_FETCH_MS,
            'my-notes-timeout',
          )
          for (const ev of mine) {
            if (ev.id) byId.set(ev.id.toLowerCase(), ev)
          }
        } catch {
          /* yalnızca global ile devam */
        }
      }

      let globalSet: Set<NDKEvent>
      try {
        globalSet = await raceWithTimeout(
          ndk
            .guardrailOff('fetch-events-usage')
            .fetchEvents(globalFilter, {
              closeOnEose: true,
              ...explicitRelaySubscriptionOpts(),
            }),
          NDK_DISCOVER_GLOBAL_FETCH_MS,
          'Notlar zaman aşımı.',
        )
      } catch (e) {
        if (byId.size === 0) throw e
        globalSet = new Set()
      }

      for (const ev of globalSet) {
        if (ev.id) byId.set(ev.id.toLowerCase(), ev)
      }

      const batch = filterDiscoverNotes(
        eventsToNotes(byId.values()),
        mutedRef.current,
      )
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
    [viewerPk, queueProfiles],
  )

  useEffect(() => {
    let cancelled = false
    untilRef.current = undefined
    liveSinceRef.current = Math.floor(Date.now() / 1000)
    setHasMore(true)

    async function initial() {
      setLoading(true)
      setError(null)
      try {
        await fetchPage('initial')
      } catch (e) {
        if (!cancelled) {
          setError(
            e instanceof Error ? e.message : 'Notlar yüklenemedi. Ağı kontrol edin.',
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
  }, [fetchPage, refreshToken])

  useLiveKind1Subscription({
    spec: { type: 'global' },
    specKey: `discover-${refreshToken}`,
    enabled: true,
    onNote: (n) => {
      if (shouldFilterDiscoverNote(n, mutedRef.current)) return
      const since = liveSinceRef.current
      if (n.createdAt < since - 120) return
      if (n.createdAt < Math.floor(Date.now() / 1000) - DISCOVER_WINDOW_SEC)
        return
      setNotes((prev) => {
        if (prev.some((x) => x.id === n.id)) return prev
        return [n, ...prev].sort((a, b) => b.createdAt - a.createdAt)
      })
      queueProfiles([n.pubkey])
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
        e instanceof Error ? e.message : 'Daha fazla not alınamadı.',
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
      { root, rootMargin: '280px', threshold: 0 },
    )

    io.observe(el)
    return () => io.disconnect()
  }, [loadMore])

  const myPkLower = viewerPk ?? ''
  const { myDiscoverNotes, globalDiscoverNotes } = useMemo(() => {
    if (!myPkLower) {
      return {
        myDiscoverNotes: [] as FeedNote[],
        globalDiscoverNotes: visibleNotes,
      }
    }
    const mine: FeedNote[] = []
    const rest: FeedNote[] = []
    for (const n of visibleNotes) {
      if (n.pubkey.toLowerCase() === myPkLower) mine.push(n)
      else rest.push(n)
    }
    mine.sort((a, b) => b.createdAt - a.createdAt)
    rest.sort((a, b) => b.createdAt - a.createdAt)
    return { myDiscoverNotes: mine, globalDiscoverNotes: rest }
  }, [visibleNotes, myPkLower])

  const renderNoteCard = (note: FeedNote) => (
    <NoteCard
      key={note.id}
      note={note}
      profile={profiles[note.pubkey]}
      myPubkeyHex={viewerPubkeyHex}
      showFollow={Boolean(viewerPubkeyHex)}
      showMuteAuthor
      showReply
      replyComposerPath="/kesfet"
      onReplyInPlace={onReplyInPlace}
      showActions={Boolean(viewerPubkeyHex)}
      likeCount={likeCounts[note.id]}
      repostCount={repostCounts[note.id]}
      initialLikeEventId={myEng.likeEventByNoteId[note.id] ?? null}
      initialRepostEventId={myEng.repostEventByNoteId[note.id] ?? null}
    />
  )

  if (loading) {
    return (
      <div className="flex flex-col items-center gap-3 px-4 py-16">
        <div
          className="h-8 w-8 animate-spin rounded-full border-2 border-gray-200 border-t-black"
          aria-hidden
        />
        <p className="text-xs text-gray-500">Notlar yükleniyor…</p>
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
    <div>
      {myDiscoverNotes.length > 0 && viewerPubkeyHex ? (
        <section
          className="border-b border-gray-200"
          aria-labelledby="discover-my-notes-heading"
        >
          <h2
            id="discover-my-notes-heading"
            className="px-4 py-3 text-xs font-medium uppercase tracking-wider text-gray-500"
          >
            Senin gönderilerin
          </h2>
          <div className="divide-y divide-gray-200">
            {myDiscoverNotes.map(renderNoteCard)}
          </div>
        </section>
      ) : null}

      {globalDiscoverNotes.length > 0 &&
      myDiscoverNotes.length > 0 &&
      viewerPubkeyHex ? (
        <h2 className="border-b border-gray-200 bg-gray-50 px-4 py-3 text-xs font-medium uppercase tracking-wider text-gray-500">
          Herkese açık akış
        </h2>
      ) : null}

      <div className="divide-y divide-gray-200">
        {globalDiscoverNotes.map(renderNoteCard)}
      </div>

      {!loading && !error && visibleNotes.length === 0 && notes.length === 0 ? (
        <p className="px-4 py-16 text-center text-sm text-gray-500">
          Bu relay’lerden henüz not gelmedi veya filtre sonucu boş.
        </p>
      ) : null}
      {!loading && !error && visibleNotes.length === 0 && notes.length > 0 ? (
        <p className="px-4 py-16 text-center text-sm text-gray-500">
          Bu sayfada gösterilecek not kalmadı (gizlediğin yazarlar veya süzgeç). Ayarlar’dan
          gizlemeyi kaldırabilirsin.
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
