import { RefreshCw } from 'lucide-react'
import { useCallback, useState } from 'react'
import { Composer } from '../components/Composer'
import { HomeFeed } from '../components/HomeFeed'
import { SEO } from '../components/SEO'
import { useConsumeReplyToLocationState } from '../hooks/useConsumeReplyToLocationState'
import { useRegisterPullRefresh } from '../hooks/useRegisterPullRefresh'
import type { ComposerReplyTarget } from '../lib/composerReply'

export function HomePage() {
  const [feedKey, setFeedKey] = useState(0)
  const [replyTarget, setReplyTarget] = useState<ComposerReplyTarget | null>(
    null,
  )
  useConsumeReplyToLocationState(setReplyTarget)

  const bumpFeed = useCallback(() => setFeedKey((k) => k + 1), [])
  useRegisterPullRefresh(bumpFeed)

  return (
    <div className="flex min-h-full flex-col bg-white">
      <SEO
        title="Ana sayfa"
        description="Takip ettiklerinin Nostr gönderileri. Yaz, yanıtla, çek-bırak ile yenile — merkeziyetsiz mikroblog."
      />
      <header className="sticky top-0 z-[1] border-b border-gray-200 bg-white px-4 py-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-xl font-medium tracking-tight text-black">Ana sayfa</h1>
            <p className="mt-0.5 text-xs text-gray-500">
              Takip ettiklerinin gönderileri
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
      <Composer
        onPosted={bumpFeed}
        replyTarget={replyTarget}
        onClearReply={() => setReplyTarget(null)}
      />
      <HomeFeed
        refreshToken={feedKey}
        onRetry={bumpFeed}
        onReplyInPlace={setReplyTarget}
      />
    </div>
  )
}
