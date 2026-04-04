import { RefreshCw, UserRound } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Link,
  Navigate,
  useLocation,
  useNavigate,
  useParams,
} from 'react-router-dom'
import { AuthorNotesFeed } from '../components/AuthorNotesFeed'
import { Composer } from '../components/Composer'
import { ProfileCopyActions } from '../components/ProfileCopyActions'
import { RemoteAvatar } from '../components/RemoteAvatar'
import { SEO } from '../components/SEO'
import { internalPathFromLocation } from '../lib/internalPath'
import { decodeNpubFromRoute, npubRoutePath } from '../lib/npubCodec'
import { shortPubkey } from '../lib/feedUtils'
import { truncateMeta } from '../lib/seoMeta'
import {
  ensureNdkConnected,
  explicitRelaySubscriptionOpts,
  getNdk,
} from '../services/ndkService'
import { useConsumeReplyToLocationState } from '../hooks/useConsumeReplyToLocationState'
import { useRegisterPullRefresh } from '../hooks/useRegisterPullRefresh'
import { useFollowsStore } from '../stores/followsStore'
import type { ComposerReplyTarget } from '../lib/composerReply'
import { useSessionStore } from '../stores/sessionStore'

type HeaderProfile = {
  display: string
  picture?: string
  about?: string
}

/**
 * NIP-19 npub ile herkese açık profil + not listesi.
 * Kendi npub’una gidilirse /profil’e yönlendirilir.
 */
export function PublicProfilePage() {
  const { npub: npubParam } = useParams<{ npub: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const myHex = useSessionStore((s) => s.pubkeyHex)
  const nsec = useSessionStore((s) => s.nsec)
  const toggleFollow = useFollowsStore((s) => s.toggleFollow)
  const [replyTarget, setReplyTarget] = useState<ComposerReplyTarget | null>(
    null,
  )
  useConsumeReplyToLocationState(setReplyTarget)

  const authorHex = useMemo(
    () => decodeNpubFromRoute(npubParam),
    [npubParam],
  )

  const isFollowing = useFollowsStore((s) =>
    authorHex ? s.following.includes(authorHex) : false,
  )

  const [header, setHeader] = useState<HeaderProfile | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)

  const bumpFeed = useCallback(() => setRefreshKey((k) => k + 1), [])
  useRegisterPullRefresh(bumpFeed)

  useEffect(() => {
    if (!authorHex) {
      const id = window.setTimeout(() => setHeader(null), 0)
      return () => clearTimeout(id)
    }
    let cancelled = false

    void (async () => {
      try {
        const ndk = getNdk()
        await ensureNdkConnected()
        const user = ndk.getUser({ pubkey: authorHex })
        const p = await user.fetchProfile({
          closeOnEose: true,
          ...explicitRelaySubscriptionOpts(),
        })
        if (cancelled) return
        if (!p) {
          setHeader({ display: shortPubkey(authorHex) })
          return
        }
        setHeader({
          display:
            (p.displayName && String(p.displayName).trim()) ||
            (p.name && String(p.name).trim()) ||
            shortPubkey(authorHex),
          picture: p.picture || p.image,
          about: p.about?.trim() || undefined,
        })
      } catch {
        if (!cancelled) setHeader({ display: shortPubkey(authorHex) })
      }
    })()

    return () => {
      cancelled = true
    }
  }, [authorHex, refreshKey])

  if (npubParam && !authorHex) {
    return (
      <div className="px-4 py-16 text-center">
        <SEO
          title="Geçersiz profil"
          description="Bu npub bağlantısı geçersiz. Keşfet veya giriş ile devam et."
        />
        <p className="text-sm text-gray-600" role="status">
          Geçersiz npub.
        </p>
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="mt-6 border border-black bg-white px-4 py-2 text-xs font-medium text-black"
        >
          Geri
        </button>
      </div>
    )
  }

  if (authorHex && myHex && authorHex === myHex.toLowerCase()) {
    return <Navigate to="/profil" replace state={location.state} />
  }

  const display = header?.display ?? (authorHex ? shortPubkey(authorHex) : '')
  const pic = header?.picture
  const npubDisplay = npubParam
    ? decodeURIComponent(npubParam)
    : ''

  const publicDesc = header?.about
    ? truncateMeta(`${display} — ${header.about}`, 160)
    : `${display} — Nostr profili ve herkese açık gönderiler (karakalem).`

  return (
    <div className="flex min-h-full flex-col bg-white">
      <SEO
        title={display}
        description={publicDesc}
        ogImage={pic}
      />
      <div className="border-b border-gray-200 px-4 py-3">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="text-xs text-gray-500 hover:text-black"
        >
          ← Geri
        </button>
      </div>

      <header className="border-b border-gray-200 px-4 py-6">
        <div className="flex gap-4">
          {pic ? (
            <RemoteAvatar
              key={`${pic}-${refreshKey}-${authorHex ?? ''}`}
              pictureUrl={pic}
              boxClassName="h-16 w-16 shrink-0"
              iconClassName="h-8 w-8 stroke-[1.25]"
            />
          ) : (
            <div
              className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border border-gray-200 bg-gray-50 text-gray-400"
              aria-hidden
            >
              <UserRound className="h-8 w-8 stroke-[1.25]" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="text-lg font-medium tracking-tight text-black">
              {display}
            </h1>
            <p className="mt-1 text-xs uppercase tracking-wider text-gray-400">
              npub
            </p>
            <p className="mt-0.5 break-all font-mono text-[11px] leading-relaxed text-gray-600">
              {npubDisplay}
            </p>
            {authorHex ? (
              <>
                <ProfileCopyActions
                  npub={npubDisplay || null}
                  profilePath={npubRoutePath(authorHex)}
                />
                {myHex ? (
                  <button
                    type="button"
                    onClick={() => toggleFollow(authorHex)}
                    aria-pressed={isFollowing}
                    aria-label={
                      isFollowing
                        ? `${display} takipten çık`
                        : `${display} kullanıcısını takip et`
                    }
                    className="mt-3 border border-gray-300 bg-white px-3 py-1.5 text-[10px] font-medium uppercase tracking-wide text-black hover:border-black"
                  >
                    {isFollowing ? 'Takipte' : 'Takip et'}
                  </button>
                ) : (
                  <p className="mt-3 text-[10px] text-gray-500">
                    <Link
                      to="/auth"
                      state={{ from: internalPathFromLocation(location) }}
                      className="underline decoration-gray-300 underline-offset-2 hover:text-black"
                    >
                      Takip için giriş yap
                    </Link>
                  </p>
                )}
              </>
            ) : null}
          </div>
        </div>
        {header?.about ? (
          <p className="mt-4 text-sm leading-relaxed text-gray-600">
            {header.about}
          </p>
        ) : null}
      </header>

      <section aria-labelledby="public-posts-heading">
        <div className="flex items-center justify-between gap-3 border-b border-gray-200 px-4 py-3">
          <h2
            id="public-posts-heading"
            className="text-xs font-medium uppercase tracking-wider text-gray-500"
          >
            Gönderiler
          </h2>
          {authorHex ? (
            <button
              type="button"
              onClick={bumpFeed}
              className="shrink-0 border border-gray-300 bg-white p-2 text-gray-600 transition-colors hover:border-black hover:text-black"
              aria-label="Gönderileri yenile"
            >
              <RefreshCw className="h-4 w-4 stroke-[1.5]" aria-hidden />
            </button>
          ) : null}
        </div>
        {authorHex ? (
          <>
            {nsec ? (
              <Composer
                onPosted={bumpFeed}
                replyTarget={replyTarget}
                onClearReply={() => setReplyTarget(null)}
              />
            ) : null}
            <AuthorNotesFeed
              authorPubkeyHex={authorHex}
              showFollowOnCards={Boolean(myHex)}
              emptyMessage="Bu kullanıcının henüz notu yok."
              refreshToken={refreshKey}
              onRetry={bumpFeed}
              replyComposerPath={location.pathname}
              onReplyInPlace={setReplyTarget}
            />
          </>
        ) : null}
      </section>

      {authorHex && myHex ? (
        <p className="px-4 py-4 text-center text-[10px] text-gray-400">
          <Link
            to={npubRoutePath(myHex)}
            className="underline decoration-gray-300 underline-offset-2 hover:text-black"
          >
            Kendi profil bağlantın
          </Link>
        </p>
      ) : null}
    </div>
  )
}
