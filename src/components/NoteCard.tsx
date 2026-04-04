import { NDKEvent } from '@nostr-dev-kit/ndk'
import {
  Copy,
  Heart,
  Link2,
  MessageCircle,
  Repeat2,
  UserRound,
  UserX,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useMatch, useNavigate } from 'react-router-dom'
import type { AuthorProfile, FeedNote } from '../lib/feedUtils'
import { formatRelativeTime, shortPubkey } from '../lib/feedUtils'
import { linkifyText } from '../lib/linkifyText'
import type { ComposerReplyTarget } from '../lib/composerReply'
import { decodeNoteOrNeventFromRoute } from '../lib/nip19NoteRoute'
import { normalizeEventIdHex } from '../lib/pubkeyNormalize'
import { npubRoutePath } from '../lib/npubCodec'
import { copyToClipboard } from '../lib/copyToClipboard'
import { internalPathFromLocation } from '../lib/internalPath'
import {
  parentNoteSnippetFromContent,
  readParentSnippetCache,
  writeParentSnippetCacheMissing,
  writeParentSnippetCacheOk,
} from '../lib/parentNoteSnippetCache'
import { fetchEventByIdForSigner } from '../services/reactionService'
import {
  ensureNdkConnected,
  explicitRelaySubscriptionOpts,
  getNdk,
} from '../services/ndkService'
import { useFollowsStore } from '../stores/followsStore'
import { useMutedStore } from '../stores/mutedStore'
import { nip19 } from 'nostr-tools'
import { RemoteAvatar } from './RemoteAvatar'

type NoteCardProps = {
  note: FeedNote
  profile?: AuthorProfile
  /** Oturum pubkey’i (hex); yoksa etkileşim çubuğu gösterilmez. */
  myPubkeyHex: string | null | undefined
  /** Başkasının notunda takip düğmesi */
  showFollow?: boolean
  /** Bu yazarın gönderilerini yerelde gizle (keşfet + ana akış); oturum gerekmez. */
  showMuteAuthor?: boolean
  /** NIP-10 yanıt; Composer’ın olduğu rota (örn. /kesfet). Varsayılan /ana. */
  showReply?: boolean
  replyComposerPath?: string
  /**
   * Zaten `replyComposerPath` rotasındayken `navigate` yerine (aynı URL + state’in
   * bazen yutulması / RootRedirect riski olmadan) yanıt hedefini üst bileşene verir.
   */
  onReplyInPlace?: (target: ComposerReplyTarget) => void
  /** Beğeni (NIP-25) + repost (NIP-18) */
  showActions?: boolean
  /** Relay’lerden gelen beğeni sayısı (benzersiz pubkey). */
  likeCount?: number
  /** Kind 6 / 16 repost sayısı (benzersiz pubkey). */
  repostCount?: number
  /** Ağdan yüklenen mevcut beğeni olay id’si (geri alma için). */
  initialLikeEventId?: string | null
  /** Ağdan yüklenen mevcut repost olay id’si. */
  initialRepostEventId?: string | null
}

/** Akışta yanıt notları: üst nota bağlantı + relay’den kısa alıntı. */
function NoteReplyParentContext({
  parentEventId,
  parentPubkeyHint,
}: {
  parentEventId: string
  parentPubkeyHint?: string
}) {
  const [snippet, setSnippet] = useState<string | null>(null)
  const [phase, setPhase] = useState<'loading' | 'ok' | 'missing'>('loading')

  const parentLink = `/n/${encodeURIComponent(
    nip19.noteEncode(parentEventId.toLowerCase()),
  )}`
  const hintLabel = parentPubkeyHint
    ? shortPubkey(parentPubkeyHint)
    : null

  useEffect(() => {
    let cancelled = false
    const pid = normalizeEventIdHex(parentEventId)

    queueMicrotask(() => {
      if (cancelled) return
      if (!pid) {
        setSnippet(null)
        setPhase('missing')
        return
      }
      const cached = readParentSnippetCache(pid)
      if (cached !== 'miss') {
        if (cached.kind === 'ok') {
          setSnippet(cached.snippet)
          setPhase('ok')
        } else {
          setSnippet(null)
          setPhase('missing')
        }
        return
      }
      setPhase('loading')
      setSnippet(null)
      void (async () => {
        try {
          await ensureNdkConnected()
          const ev = await getNdk().fetchEvent(pid, {
            closeOnEose: true,
            ...explicitRelaySubscriptionOpts(),
          })
          if (cancelled) return
          if (!ev || ev.kind !== 1) {
            writeParentSnippetCacheMissing(pid)
            setPhase('missing')
            return
          }
          const snip = parentNoteSnippetFromContent(ev.content ?? '')
          writeParentSnippetCacheOk(pid, snip)
          setSnippet(snip)
          setPhase('ok')
        } catch {
          if (!cancelled) {
            writeParentSnippetCacheMissing(pid)
            setPhase('missing')
          }
        }
      })()
    })

    return () => {
      cancelled = true
    }
  }, [parentEventId])

  return (
    <div className="mt-2 border-l-2 border-gray-300 pl-2.5">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[10px] font-medium uppercase tracking-wide text-gray-500">
        <span>Yanıt</span>
        {hintLabel ? (
          <span className="normal-case font-normal tracking-normal text-gray-400">
            üst: {hintLabel}
          </span>
        ) : null}
        <Link
          to={parentLink}
          className="normal-case font-normal tracking-normal text-black underline decoration-gray-400 underline-offset-2"
        >
          Üst notu aç
        </Link>
      </div>
      {phase === 'loading' ? (
        <p className="mt-1 text-[11px] text-gray-400">Üst metin yükleniyor…</p>
      ) : null}
      {phase === 'ok' ? (
        <p className="mt-1.5 whitespace-pre-wrap break-words text-[12px] leading-snug text-gray-700">
          {snippet == null || snippet === '' ? (
            <span className="text-gray-400">(boş)</span>
          ) : (
            snippet
          )}
        </p>
      ) : null}
      {phase === 'missing' ? (
        <p className="mt-1 text-[11px] text-gray-400">
          Üst not seçili relay’lerde görünmüyor — bağlantıdan açmayı dene.
        </p>
      ) : null}
    </div>
  )
}

/**
 * Tek gönderi satırı — avatar, isim, metin, isteğe bağlı takip + kalp + repost.
 * UI monokrom; kalp doldurulunca siyah. Beğeni / repost tekrar tıklanınca silinir (NIP-09).
 */
export function NoteCard({
  note,
  profile,
  myPubkeyHex,
  showFollow = false,
  showMuteAuthor = false,
  showReply = false,
  replyComposerPath = '/ana',
  onReplyInPlace,
  showActions = false,
  likeCount,
  repostCount,
  initialLikeEventId = null,
  initialRepostEventId = null,
}: NoteCardProps) {
  const location = useLocation()
  const navigate = useNavigate()
  const noteRouteMatch = useMatch('/n/:encoded')
  const onSameNotePermalink = useMemo(() => {
    const enc = noteRouteMatch?.params?.encoded
    if (!enc) return false
    const ptr = decodeNoteOrNeventFromRoute(enc)
    return ptr?.id === note.id.toLowerCase()
  }, [noteRouteMatch?.params?.encoded, note.id])

  const name = profile?.display ?? shortPubkey(note.pubkey)
  const pic = profile?.picture
  const isSelf = Boolean(
    myPubkeyHex && note.pubkey === myPubkeyHex,
  )
  const isFollowing = useFollowsStore((s) =>
    s.following.includes(note.pubkey.toLowerCase()),
  )
  const toggleFollow = useFollowsStore((s) => s.toggleFollow)
  const mutePubkey = useMutedStore((s) => s.mutePubkey)

  const [likeEventId, setLikeEventId] = useState<string | null>(
    initialLikeEventId,
  )
  const [repostEventId, setRepostEventId] = useState<string | null>(
    initialRepostEventId,
  )
  const [busy, setBusy] = useState<'like' | 'repost' | null>(null)
  const [actionErr, setActionErr] = useState<string | null>(null)
  const [copyFeedback, setCopyFeedback] = useState<'idle' | 'ok' | 'err'>(
    'idle',
  )

  useEffect(() => {
    setLikeEventId(initialLikeEventId)
    setRepostEventId(initialRepostEventId)
  }, [note.id, initialLikeEventId, initialRepostEventId])

  const canInteract = Boolean(myPubkeyHex) && showActions

  const baseLikes = likeCount ?? 0
  const baseReposts = repostCount ?? 0

  const liked = Boolean(likeEventId)
  const reposted = Boolean(repostEventId)

  const profileLink = npubRoutePath(note.pubkey)
  const notePermalink = `/n/${encodeURIComponent(
    nip19.noteEncode(note.id.toLowerCase()),
  )}`

  const replyPreviewText =
    note.content.length > 480
      ? `${note.content.slice(0, 480).trimEnd()}…`
      : note.content

  const loadTargetEvent = async (): Promise<NDKEvent | null> => {
    const ndk = getNdk()
    await ensureNdkConnected()
    const full = await ndk.fetchEvent(note.id.toLowerCase(), {
      closeOnEose: true,
      ...explicitRelaySubscriptionOpts(),
    })
    return full
  }

  const onLike = async () => {
    if (!canInteract || busy) return
    setBusy('like')
    setActionErr(null)
    try {
      const full = await loadTargetEvent()
      if (!full) {
        setActionErr('Not bulunamadı')
        return
      }
      if (likeEventId) {
        const reactionEv = await fetchEventByIdForSigner(likeEventId)
        if (reactionEv) await reactionEv.delete('', true)
        setLikeEventId(null)
      } else {
        const ev = await full.react('+', true)
        setLikeEventId(ev.id)
      }
    } catch {
      setActionErr(
        likeEventId ? 'Beğeni kaldırılamadı' : 'Beğeni gönderilemedi',
      )
    } finally {
      setBusy(null)
    }
  }

  const onRepost = async () => {
    if (!canInteract || busy) return
    setBusy('repost')
    setActionErr(null)
    try {
      const full = await loadTargetEvent()
      if (!full) {
        setActionErr('Not bulunamadı')
        return
      }
      if (repostEventId) {
        const repostEv = await fetchEventByIdForSigner(repostEventId)
        if (repostEv) await repostEv.delete('', true)
        setRepostEventId(null)
      } else {
        const ev = await full.repost(true)
        setRepostEventId(ev.id)
      }
    } catch {
      setActionErr(
        repostEventId ? 'Repost kaldırılamadı' : 'Repost gönderilemedi',
      )
    } finally {
      setBusy(null)
    }
  }

  const shownLikes = baseLikes
  const shownReposts = baseReposts

  return (
    <article
      className="flex gap-3 px-4 py-4"
      aria-label={`Gönderi ${name}`}
    >
      <div className="shrink-0">
        {pic ? (
          <RemoteAvatar
            key={`${note.pubkey}-${pic}`}
            pictureUrl={pic}
            boxClassName="h-10 w-10"
            iconClassName="h-5 w-5 stroke-[1.25]"
          />
        ) : (
          <div
            className="flex h-10 w-10 items-center justify-center rounded-full border border-gray-200 bg-gray-50 text-gray-400"
            aria-hidden
          >
            <UserRound className="h-5 w-5 stroke-[1.25]" />
          </div>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="space-y-1.5">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0">
            <Link
              to={profileLink}
              className="truncate text-sm font-medium text-black hover:underline decoration-gray-400 underline-offset-2"
            >
              {name}
            </Link>
            <time
              className="shrink-0 text-xs text-gray-400"
              dateTime={new Date(note.createdAt * 1000).toISOString()}
            >
              {formatRelativeTime(note.createdAt)}
            </time>
            {!onSameNotePermalink ? (
              <Link
                to={notePermalink}
                className="shrink-0 text-gray-400 transition-colors hover:text-black"
                title="Not kalıcı bağlantısı"
                aria-label="Not kalıcı bağlantısı"
              >
                <Link2 className="h-3.5 w-3.5 stroke-[1.5]" aria-hidden />
              </Link>
            ) : null}
          </div>
          {(showFollow && !isSelf) || (showMuteAuthor && !isSelf) ? (
            <div className="flex flex-wrap items-center gap-1">
              {showFollow && !isSelf ? (
                <button
                  type="button"
                  onClick={() => toggleFollow(note.pubkey)}
                  aria-pressed={isFollowing}
                  aria-label={
                    isFollowing
                      ? `${name} takipten çık`
                      : `${name} kullanıcısını takip et`
                  }
                  className="border border-gray-300 bg-white px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-black hover:border-black"
                >
                  {isFollowing ? 'Takipte' : 'Takip et'}
                </button>
              ) : null}
              {showMuteAuthor && !isSelf ? (
                <button
                  type="button"
                  onClick={() => mutePubkey(note.pubkey)}
                  aria-label={`${name} — gönderilerini gizle`}
                  title="Bu yazarın notlarını keşfet ve ana akışta gösterme"
                  className="inline-flex items-center gap-0.5 border border-gray-200 bg-white px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-gray-600 hover:border-gray-400 hover:text-black"
                >
                  <UserX className="h-3 w-3 stroke-[1.5]" aria-hidden />
                  Gizle
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
        {note.replyParentEventId &&
        note.replyParentEventId !== note.id ? (
          <NoteReplyParentContext
            parentEventId={note.replyParentEventId}
            parentPubkeyHint={note.replyParentPubkey}
          />
        ) : null}
        <p className="mt-1 whitespace-pre-wrap break-words text-[15px] leading-relaxed text-black">
          {linkifyText(note.content)}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
          <button
            type="button"
            onClick={() => {
              void (async () => {
                const ok = await copyToClipboard(note.content)
                setCopyFeedback(ok ? 'ok' : 'err')
                window.setTimeout(() => setCopyFeedback('idle'), 2000)
              })()
            }}
            className="inline-flex items-center gap-1 text-[10px] font-medium uppercase tracking-wide text-gray-400 transition-colors hover:text-black"
            aria-label="Not metnini kopyala"
          >
            <Copy className="h-3.5 w-3.5 stroke-[1.5]" aria-hidden />
            {copyFeedback === 'ok'
              ? 'Kopyalandı'
              : copyFeedback === 'err'
                ? 'Kopyalanamadı'
                : 'Kopyala'}
          </button>
        </div>

        {canInteract ? (
          <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2">
            <button
              type="button"
              onClick={() => void onLike()}
              disabled={busy === 'like'}
              className="flex items-center gap-1.5 text-gray-500 transition-colors hover:text-black disabled:opacity-40"
              aria-label={liked ? 'Beğeniyi kaldır' : 'Beğen'}
            >
              <Heart
                className={`h-4 w-4 stroke-[1.5] ${liked ? 'fill-black text-black' : ''}`}
              />
              <span className="text-xs">{liked ? 'Kaldır' : 'Beğen'}</span>
              {shownLikes > 0 ? (
                <span className="min-w-[1.25rem] text-xs tabular-nums text-gray-400">
                  {shownLikes}
                </span>
              ) : null}
            </button>
            <button
              type="button"
              onClick={() => void onRepost()}
              disabled={busy === 'repost'}
              className="flex items-center gap-1.5 text-gray-500 transition-colors hover:text-black disabled:opacity-40"
              aria-label={reposted ? 'Repostu kaldır' : 'Yeniden paylaş'}
            >
              <Repeat2 className="h-4 w-4 stroke-[1.5]" />
              <span className="text-xs">{reposted ? 'Kaldır' : 'Repost'}</span>
              {shownReposts > 0 ? (
                <span className="min-w-[1.25rem] text-xs tabular-nums text-gray-400">
                  {shownReposts}
                </span>
              ) : null}
            </button>
            {showReply && !isSelf && myPubkeyHex ? (
              <button
                type="button"
                onClick={() => {
                  const replyTo: ComposerReplyTarget = {
                    id: note.id,
                    pubkey: note.pubkey,
                    preview: replyPreviewText,
                    authorName: name,
                  }
                  if (
                    onReplyInPlace &&
                    location.pathname === replyComposerPath
                  ) {
                    onReplyInPlace(replyTo)
                    return
                  }
                  navigate(
                    {
                      pathname: replyComposerPath,
                      search: location.search,
                    },
                    { state: { replyTo } },
                  )
                }}
                className="flex items-center gap-1.5 border-0 bg-transparent p-0 text-left text-gray-500 transition-colors hover:text-black"
              >
                <MessageCircle className="h-4 w-4 stroke-[1.5]" aria-hidden />
                <span className="text-xs">Yanıtla</span>
              </button>
            ) : null}
          </div>
        ) : null}

        {showReply && !isSelf && !myPubkeyHex ? (
          <div className="mt-3">
            <Link
              to="/auth"
              state={{
                from: internalPathFromLocation(location),
                pendingReply: {
                  id: note.id,
                  pubkey: note.pubkey,
                  preview: replyPreviewText,
                  authorName: name,
                },
              }}
              className="inline-flex items-center gap-1.5 text-xs text-gray-500 transition-colors hover:text-black"
              aria-label="Giriş yap ve yanıtla"
            >
              <MessageCircle className="h-4 w-4 stroke-[1.5]" aria-hidden />
              Yanıtla
            </Link>
          </div>
        ) : null}

        {actionErr ? (
          <p className="mt-2 text-xs text-gray-500">{actionErr}</p>
        ) : null}
      </div>
    </article>
  )
}
