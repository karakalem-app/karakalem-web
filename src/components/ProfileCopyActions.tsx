import { Copy, Link2 } from 'lucide-react'
import { useCallback, useState } from 'react'
import { copyToClipboard } from '../lib/copyToClipboard'

type ProfileCopyActionsProps = {
  npub: string | null | undefined
  /** Örn. `/p/npub1…` — tam URL olarak panoya yazılır. */
  profilePath?: string | null
}

export function ProfileCopyActions({
  npub,
  profilePath,
}: ProfileCopyActionsProps) {
  const [copied, setCopied] = useState<'npub' | 'link' | null>(null)
  const [copyErr, setCopyErr] = useState(false)

  const showCopied = useCallback((which: 'npub' | 'link') => {
    setCopyErr(false)
    setCopied(which)
    window.setTimeout(() => setCopied(null), 2000)
  }, [])

  const flashCopyErr = useCallback(() => {
    setCopyErr(true)
    window.setTimeout(() => setCopyErr(false), 2500)
  }, [])

  const onCopyNpub = async () => {
    if (!npub?.trim()) return
    const ok = await copyToClipboard(npub.trim())
    if (ok) showCopied('npub')
    else flashCopyErr()
  }

  const onCopyProfileLink = async () => {
    if (!profilePath?.trim()) return
    const path = profilePath.startsWith('/')
      ? profilePath
      : `/${profilePath}`
    const url = `${window.location.origin}${path}`
    const ok = await copyToClipboard(url)
    if (ok) showCopied('link')
    else flashCopyErr()
  }

  if (!npub?.trim() && !profilePath?.trim()) return null

  const btnClass =
    'inline-flex items-center gap-1.5 border border-gray-300 bg-white px-2.5 py-1.5 text-[10px] font-medium uppercase tracking-wide text-black transition-colors hover:border-black'

  return (
    <div className="mt-3 space-y-2">
      <div className="flex flex-wrap gap-2">
        {npub?.trim() ? (
          <button
            type="button"
            onClick={() => void onCopyNpub()}
            className={btnClass}
            aria-label="npub adresini panoya kopyala"
          >
            <Copy className="h-3.5 w-3.5 stroke-[1.5]" aria-hidden />
            npub kopyala
          </button>
        ) : null}
        {profilePath?.trim() ? (
          <button
            type="button"
            onClick={() => void onCopyProfileLink()}
            className={btnClass}
            aria-label="Profil sayfasının tam bağlantısını panoya kopyala"
          >
            <Link2 className="h-3.5 w-3.5 stroke-[1.5]" aria-hidden />
            Profil linki
          </button>
        ) : null}
      </div>
      {copyErr ? (
        <p className="text-[10px] text-gray-600" role="alert">
          Panoya kopyalanamadı.
        </p>
      ) : null}
      {copied === 'npub' ? (
        <p className="text-[10px] text-gray-500" role="status">
          npub panoya kopyalandı.
        </p>
      ) : null}
      {copied === 'link' ? (
        <p className="text-[10px] text-gray-500" role="status">
          Profil bağlantısı panoya kopyalandı.
        </p>
      ) : null}
    </div>
  )
}
