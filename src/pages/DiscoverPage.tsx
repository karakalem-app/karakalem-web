import { RefreshCw } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Composer } from '../components/Composer'
import { DiscoverFeed } from '../components/DiscoverFeed'
import { SEO } from '../components/SEO'
import { DEFAULT_RELAY_URLS } from '../config/relays'
import type { ComposerReplyTarget } from '../lib/composerReply'
import { internalPathFromLocation } from '../lib/internalPath'
import { useConsumeReplyToLocationState } from '../hooks/useConsumeReplyToLocationState'
import { useRegisterPullRefresh } from '../hooks/useRegisterPullRefresh'
import { useRelaysStore } from '../stores/relaysStore'
import { useSessionStore } from '../stores/sessionStore'

export function DiscoverPage() {
  const location = useLocation()
  const [feedKey, setFeedKey] = useState(0)
  const [replyTarget, setReplyTarget] = useState<ComposerReplyTarget | null>(
    null,
  )
  useConsumeReplyToLocationState(setReplyTarget)
  const nsec = useSessionStore((s) => s.nsec)
  const extraCount = useRelaysStore((s) => s.extraRelayUrls.length)

  const bumpFeed = useCallback(() => setFeedKey((k) => k + 1), [])
  useRegisterPullRefresh(bumpFeed)

  const relaySubtitle = useMemo(() => {
    const base = DEFAULT_RELAY_URLS.map((u) =>
      u.replace(/^wss?:\/\//, ''),
    ).join(' · ')
    return extraCount > 0 ? `${base} · +${extraCount} ek` : base
  }, [extraCount])

  return (
    <div className="flex min-h-full flex-col bg-white">
      <SEO
        title="Keşfet"
        description="Relay’lerden gelen herkese açık Nostr akışı. Siyah-beyaz arayüzle sansürsüz keşfet; sunucu yok."
      />
      <header className="sticky top-0 z-[1] border-b border-gray-200 bg-white px-4 py-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-xl font-medium tracking-tight text-black">Keşfet</h1>
            <p className="mt-0.5 text-xs text-gray-500">{relaySubtitle}</p>
            <p className="mt-1 text-[10px] text-gray-400">
              <Link
                to="/profil/ayarlar"
                className="underline decoration-gray-300 underline-offset-2 hover:text-gray-600"
              >
                Relay ayarları
              </Link>
            </p>
          </div>
          <button
            type="button"
            onClick={bumpFeed}
            className="shrink-0 border border-gray-300 bg-white p-2 text-gray-600 transition-colors hover:border-black hover:text-black"
            aria-label="Akışı yenile"
          >
            <RefreshCw className="h-4 w-4 stroke-[1.5]" aria-hidden />
          </button>
        </div>
      </header>
      {nsec ? (
        <Composer
          onPosted={bumpFeed}
          replyTarget={replyTarget}
          onClearReply={() => setReplyTarget(null)}
        />
      ) : null}
      <DiscoverFeed
        refreshToken={feedKey}
        onRetry={bumpFeed}
        onReplyInPlace={setReplyTarget}
      />
      {!nsec ? (
        <footer className="mt-auto border-t border-gray-200 px-4 py-6 text-center">
          <p className="text-xs leading-relaxed text-gray-500">
            Takip listesi, gönderi yazma ve beğeni için{' '}
            <Link
              to="/auth"
              state={{ from: internalPathFromLocation(location) }}
              className="font-medium text-black underline decoration-gray-400 underline-offset-2"
            >
              giriş yap
            </Link>
            .
          </p>
        </footer>
      ) : null}
    </div>
  )
}
