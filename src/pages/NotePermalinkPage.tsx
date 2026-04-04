import { RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Composer } from '../components/Composer'
import { NoteCard } from '../components/NoteCard'
import { NotePermalinkCopyActions } from '../components/NotePermalinkCopyActions'
import { SEO } from '../components/SEO'
import { PROFILE_KIND0_FETCH_CONCURRENCY } from '../config/profileFetchConcurrency'
import { AsyncSemaphore } from '../lib/asyncSemaphore'
import type { AuthorProfile, FeedNote } from '../lib/feedUtils'
import { kind1EventToFeedNote, shortPubkey } from '../lib/feedUtils'
import {
  parentNoteSnippetFromContent,
  writeParentSnippetCacheOk,
} from '../lib/parentNoteSnippetCache'
import { truncateMeta } from '../lib/seoMeta'
import { decodeNoteOrNeventFromRoute } from '../lib/nip19NoteRoute'
import { npubRoutePath } from '../lib/npubCodec'
import {
  ensureNdkConnected,
  explicitRelaySubscriptionOpts,
  getNdk,
  resetNdkAfterRelayChange,
} from '../services/ndkService'
import { fetchKind1RepliesToEventId } from '../services/noteThreadService'
import { useRelaysStore } from '../stores/relaysStore'
import { useConsumeReplyToLocationState } from '../hooks/useConsumeReplyToLocationState'
import { useLiveRepliesToEvent } from '../hooks/useLiveRepliesToEvent'
import { useMyNoteEngagements } from '../hooks/useMyNoteEngagements'
import { useRegisterPullRefresh } from '../hooks/useRegisterPullRefresh'
import { useNoteEngagementCounts } from '../hooks/useNoteEngagementCounts'
import type { ComposerReplyTarget } from '../lib/composerReply'
import { internalPathFromLocation } from '../lib/internalPath'
import { useSessionStore } from '../stores/sessionStore'

const REPLY_PROFILE_TIMEOUT_MS = 7000

/**
 * `/n/:encoded` — NIP-19 `note1` / `nevent1` ile tek gönderi (Kind 1 veya repost üzerinden).
 */
export function NotePermalinkPage() {
  const { encoded } = useParams<{ encoded: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const myHex = useSessionStore((s) => s.pubkeyHex)
  const nsec = useSessionStore((s) => s.nsec)
  const [replyTarget, setReplyTarget] = useState<ComposerReplyTarget | null>(
    null,
  )
  useConsumeReplyToLocationState(setReplyTarget)
  const appliedForEncodedRef = useRef<string | null>(null)

  const pointer = useMemo(
    () => (encoded ? decodeNoteOrNeventFromRoute(encoded) : null),
    [encoded],
  )

  useEffect(() => {
    if (
      !pointer ||
      !encoded ||
      appliedForEncodedRef.current === encoded ||
      pointer.relayHints.length === 0
    ) {
      return
    }
    appliedForEncodedRef.current = encoded
    let anyAdded = false
    for (const r of pointer.relayHints) {
      const res = useRelaysStore.getState().addRelayUrl(r)
      if (res.ok) anyAdded = true
    }
    if (anyAdded) void resetNdkAfterRelayChange()
  }, [encoded, pointer])

  const [note, setNote] = useState<FeedNote | null>(null)
  const [viaRepost, setViaRepost] = useState(false)
  const [profile, setProfile] = useState<AuthorProfile | undefined>(undefined)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [replies, setReplies] = useState<FeedNote[]>([])
  const [replyProfiles, setReplyProfiles] = useState<
    Record<string, AuthorProfile>
  >({})
  const [repliesFetchDone, setRepliesFetchDone] = useState(false)
  const [pageReloadSeq, setPageReloadSeq] = useState(0)

  const bumpPage = useCallback(() => {
    setPageReloadSeq((n) => n + 1)
  }, [])
  useRegisterPullRefresh(bumpPage)

  const threadRootId = useMemo(
    () => (pointer?.id ? pointer.id.toLowerCase() : null),
    [pointer],
  )
  const combinedNotes = useMemo(() => {
    if (
      !note ||
      !threadRootId ||
      note.id.toLowerCase() !== threadRootId
    ) {
      return []
    }
    return [note, ...replies]
  }, [note, threadRootId, replies])

  const { likeCounts, repostCounts } = useNoteEngagementCounts(combinedNotes)
  const myEng = useMyNoteEngagements(combinedNotes, myHex)

  const replyProfilesLoadingRef = useRef<Set<string>>(new Set())
  const replyProfilesCacheRef = useRef<Record<string, AuthorProfile>>({})
  const replyProfileSemRef = useRef(
    new AsyncSemaphore(PROFILE_KIND0_FETCH_CONCURRENCY),
  )

  useEffect(() => {
    if (!pointer) {
      const id = window.setTimeout(() => {
        setLoading(false)
        setNote(null)
        setError(null)
      }, 0)
      return () => clearTimeout(id)
    }

    let cancelled = false

    void (async () => {
      setLoading(true)
      setError(null)
      setViaRepost(false)
      try {
        const ndk = getNdk()
        await ensureNdkConnected()
        const rootIdHex = pointer.id.toLowerCase()
        const fetchOpts = {
          closeOnEose: true,
          ...explicitRelaySubscriptionOpts(),
        } as const
        let ev = await ndk.fetchEvent(rootIdHex, fetchOpts)
        if (cancelled) return

        let repost = false
        if (ev && (ev.kind === 6 || ev.kind === 16)) {
          repost = true
          const eid = ev.tags.find((t) => t[0] === 'e')?.[1]?.toLowerCase()
          if (eid) {
            ev = await ndk.fetchEvent(eid, fetchOpts)
          } else {
            ev = null
          }
        }

        if (cancelled) return

        if (!ev || ev.kind !== 1) {
          setNote(null)
          setError(
            ev && ev.kind !== 1
              ? 'Bu bağlantı bir metin notu (Kind 1) değil veya repost hedefi bulunamadı.'
              : 'Not relay’lerde bulunamadı.',
          )
          setLoading(false)
          return
        }

        const n = kind1EventToFeedNote(ev)
        if (!n) {
          setNote(null)
          setError('Not okunamadı.')
          setLoading(false)
          return
        }

        setNote(n)
        setViaRepost(repost)
        writeParentSnippetCacheOk(
          n.id,
          parentNoteSnippetFromContent(n.content),
        )

        const user = ndk.getUser({ pubkey: n.pubkey })
        const p = await user.fetchProfile({
          closeOnEose: true,
          ...explicitRelaySubscriptionOpts(),
        })
        if (cancelled) return
        if (p) {
          setProfile({
            display:
              (p.displayName && String(p.displayName).trim()) ||
              (p.name && String(p.name).trim()) ||
              shortPubkey(n.pubkey),
            picture: p.picture || p.image,
          })
        } else {
          setProfile({ display: shortPubkey(n.pubkey) })
        }
      } catch {
        if (!cancelled) {
          setNote(null)
          setError('Not yüklenemedi.')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [pointer, pageReloadSeq])

  const noteMatchesPointer = Boolean(
    note &&
      threadRootId &&
      note.id.toLowerCase() === threadRootId,
  )

  const mergeLiveReply = useCallback((incoming: FeedNote) => {
    setReplies((prev) => {
      if (prev.some((x) => x.id === incoming.id)) return prev
      return [...prev, incoming].sort((a, b) => a.createdAt - b.createdAt)
    })
  }, [])

  useLiveRepliesToEvent({
    rootEventId: threadRootId,
    enabled: noteMatchesPointer,
    onReply: mergeLiveReply,
  })

  useEffect(() => {
    if (!noteMatchesPointer || !threadRootId) {
      queueMicrotask(() => {
        setReplies([])
        setRepliesFetchDone(false)
      })
      return
    }

    setRepliesFetchDone(false)
    replyProfilesCacheRef.current = {}
    setReplyProfiles({})

    let cancelled = false
    void (async () => {
      try {
        const list = await fetchKind1RepliesToEventId(threadRootId)
        if (!cancelled) setReplies(list)
      } catch {
        if (!cancelled) setReplies([])
      } finally {
        if (!cancelled) setRepliesFetchDone(true)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [noteMatchesPointer, threadRootId, pageReloadSeq])

  useEffect(() => {
    if (replies.length === 0) return

    const ndk = getNdk()
    const sem = replyProfileSemRef.current
    for (const pk of new Set(replies.map((r) => r.pubkey))) {
      if (
        replyProfilesCacheRef.current[pk] ||
        replyProfilesLoadingRef.current.has(pk)
      ) {
        continue
      }
      replyProfilesLoadingRef.current.add(pk)
      void sem.run(async () => {
        try {
          await ensureNdkConnected()
          const user = ndk.getUser({ pubkey: pk })
          const p = await Promise.race([
            user.fetchProfile({
              closeOnEose: true,
              ...explicitRelaySubscriptionOpts(),
            }),
            new Promise<null>((resolve) =>
              setTimeout(() => resolve(null), REPLY_PROFILE_TIMEOUT_MS),
            ),
          ])
          const display =
            (p?.displayName && String(p.displayName).trim()) ||
            (p?.name && String(p.name).trim()) ||
            shortPubkey(pk)
          const picture = p?.picture || p?.image
          setReplyProfiles((prev) => {
            if (prev[pk]) return prev
            const prof: AuthorProfile = { display: display, picture }
            replyProfilesCacheRef.current[pk] = prof
            return { ...prev, [pk]: prof }
          })
        } catch {
          setReplyProfiles((prev) => {
            if (prev[pk]) return prev
            const prof: AuthorProfile = { display: shortPubkey(pk) }
            replyProfilesCacheRef.current[pk] = prof
            return { ...prev, [pk]: prof }
          })
        } finally {
          replyProfilesLoadingRef.current.delete(pk)
        }
      })
    }
  }, [replies])

  if (!encoded || !pointer) {
    return (
      <div className="flex min-h-full flex-col bg-white px-4 py-16 text-center">
        <SEO
          title="Geçersiz not"
          description="note1 veya nevent1 bağlantısı geçersiz. Keşfet veya ana sayfadan devam et."
          canonicalPath={
            encoded ? `/n/${encodeURIComponent(encoded)}` : '/kesfet'
          }
        />
        <p className="text-sm text-gray-600" role="status">
          Geçersiz not bağlantısı (note1 / nevent1).
        </p>
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="mt-6 border border-black bg-white px-4 py-2 text-xs font-medium text-black"
        >
          Geri
        </button>
        <p className="mt-6 text-xs text-gray-400">
          <Link to="/kesfet" className="underline decoration-gray-300 underline-offset-2">
            Keşfet
          </Link>
          {myHex ? (
            <>
              {' · '}
              <Link to="/ana" className="underline decoration-gray-300 underline-offset-2">
                Ana sayfa
              </Link>
            </>
          ) : (
            <>
              {' · '}
              <Link
                to="/auth"
                state={{ from: internalPathFromLocation(location) }}
                className="underline decoration-gray-300 underline-offset-2"
              >
                Giriş
              </Link>
            </>
          )}
        </p>
      </div>
    )
  }

  const noteCanonical =
    encoded ? `/n/${encodeURIComponent(encoded)}` : undefined

  return (
    <div className="flex min-h-full flex-col bg-white">
      {loading ? (
        <SEO
          title="Not"
          description="Nostr metin notu yükleniyor…"
          canonicalPath={noteCanonical}
          ogType="article"
        />
      ) : error ? (
        <SEO
          title="Not"
          description={truncateMeta(error, 200)}
          canonicalPath={noteCanonical}
          ogType="article"
        />
      ) : note ? (
        <SEO
          title={truncateMeta(
            note.content.split('\n').find((l) => l.trim())?.trim() || 'Not',
            52,
          )}
          description={truncateMeta(
            `${profile?.display ?? shortPubkey(note.pubkey)}: ${note.content}`,
            165,
          )}
          ogImage={profile?.picture}
          canonicalPath={noteCanonical}
          ogType="article"
        />
      ) : (
        <SEO
          title="Not"
          description="Nostr notu"
          canonicalPath={noteCanonical}
          ogType="article"
        />
      )}
      <div className="flex items-center justify-between gap-3 border-b border-gray-200 px-4 py-3">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="text-xs text-gray-500 hover:text-black"
        >
          ← Geri
        </button>
        <button
          type="button"
          onClick={bumpPage}
          disabled={!pointer}
          className="shrink-0 border border-gray-300 bg-white p-2 text-gray-600 transition-colors hover:border-black hover:text-black disabled:opacity-40"
          aria-label="Notu ve yanıtları yenile"
        >
          <RefreshCw className="h-4 w-4 stroke-[1.5]" aria-hidden />
        </button>
      </div>

      {nsec ? (
        <Composer
          onPosted={bumpPage}
          replyTarget={replyTarget}
          onClearReply={() => setReplyTarget(null)}
        />
      ) : null}

      {loading ? (
        <div className="flex flex-col items-center gap-3 px-4 py-16">
          <div
            className="h-8 w-8 animate-spin rounded-full border-2 border-gray-200 border-t-black"
            aria-hidden
          />
          <p className="text-xs text-gray-500">Not yükleniyor…</p>
        </div>
      ) : null}

      {!loading && error ? (
        <div className="px-4 py-12 text-center">
          <p className="text-sm text-gray-600">{error}</p>
          <button
            type="button"
            onClick={bumpPage}
            className="mt-6 border border-black bg-white px-4 py-2 text-xs font-medium text-black"
          >
            Yeniden dene
          </button>
        </div>
      ) : null}

      {!loading && note && !error ? (
        <div className="divide-y divide-gray-200">
          {viaRepost ? (
            <p className="px-4 py-2 text-[10px] font-medium uppercase tracking-wide text-gray-400">
              Yeniden paylaşım — orijinal gönderi
            </p>
          ) : null}
          <NoteCard
            note={note}
            profile={profile}
            myPubkeyHex={myHex}
            showFollow={Boolean(myHex)}
            showMuteAuthor={
              !myHex || note.pubkey.toLowerCase() !== myHex.toLowerCase()
            }
            showReply
            replyComposerPath={location.pathname}
            onReplyInPlace={setReplyTarget}
            showActions={Boolean(myHex)}
            likeCount={likeCounts[note.id]}
            repostCount={repostCounts[note.id]}
            initialLikeEventId={myEng.likeEventByNoteId[note.id] ?? null}
            initialRepostEventId={myEng.repostEventByNoteId[note.id] ?? null}
          />
          <NotePermalinkCopyActions noteIdHex={note.id} />
          {!repliesFetchDone &&
          replies.length === 0 &&
          noteMatchesPointer ? (
            <p className="border-t border-gray-200 px-4 py-4 text-center text-xs text-gray-500">
              Yanıtlar aranıyor…
            </p>
          ) : null}
          {repliesFetchDone && replies.length === 0 ? (
            <p className="border-t border-gray-200 px-4 py-4 text-center text-xs text-gray-500">
              Bu nota bağlı yanıt görünmüyor (seçili relay’lere göre).
            </p>
          ) : null}
          {replies.length > 0 ? (
            <>
              <p className="border-t border-gray-200 px-4 py-2 text-[10px] font-medium uppercase tracking-wide text-gray-400">
                Yanıtlar ({replies.length})
              </p>
              {replies.map((r) => (
                <NoteCard
                  key={r.id}
                  note={r}
                  profile={replyProfiles[r.pubkey]}
                  myPubkeyHex={myHex}
                  showFollow={Boolean(myHex)}
                  showMuteAuthor={
                    !myHex || r.pubkey.toLowerCase() !== myHex.toLowerCase()
                  }
                  showReply
                  replyComposerPath={location.pathname}
                  onReplyInPlace={setReplyTarget}
                  showActions={Boolean(myHex)}
                  likeCount={likeCounts[r.id]}
                  repostCount={repostCounts[r.id]}
                  initialLikeEventId={
                    myEng.likeEventByNoteId[r.id] ?? null
                  }
                  initialRepostEventId={
                    myEng.repostEventByNoteId[r.id] ?? null
                  }
                />
              ))}
            </>
          ) : null}
          <p className="px-4 py-4 text-center text-[10px] text-gray-400">
            <Link
              to={npubRoutePath(note.pubkey)}
              className="underline decoration-gray-300 underline-offset-2 hover:text-black"
            >
              Yazarın profili
            </Link>
          </p>
        </div>
      ) : null}
    </div>
  )
}
