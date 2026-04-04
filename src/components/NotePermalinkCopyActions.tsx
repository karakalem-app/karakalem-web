import { Copy, Link2 } from 'lucide-react'
import { nip19 } from 'nostr-tools'
import { useState } from 'react'
import { copyToClipboard } from '../lib/copyToClipboard'

type NotePermalinkCopyActionsProps = {
  noteIdHex: string
}

/**
 * Not sayfası: tam uygulama URL’si ve NIP-19 `note1…` panoya.
 */
export function NotePermalinkCopyActions({ noteIdHex }: NotePermalinkCopyActionsProps) {
  const [copied, setCopied] = useState<'app' | 'nip19' | null>(null)
  const [copyErr, setCopyErr] = useState(false)

  const showCopied = (which: 'app' | 'nip19') => {
    setCopyErr(false)
    setCopied(which)
    window.setTimeout(() => setCopied(null), 2000)
  }

  const flashCopyErr = () => {
    setCopyErr(true)
    window.setTimeout(() => setCopyErr(false), 2500)
  }

  const bech = nip19.noteEncode(noteIdHex.toLowerCase())
  const appPath = `/n/${encodeURIComponent(bech)}`
  const fullUrl = `${window.location.origin}${appPath}`

  const btnClass =
    'inline-flex items-center gap-1.5 border border-gray-300 bg-white px-2.5 py-1.5 text-[10px] font-medium uppercase tracking-wide text-black transition-colors hover:border-black'

  return (
    <div className="px-4 py-4 space-y-2">
      <p className="text-[10px] font-medium uppercase tracking-wider text-gray-400">
        Paylaş
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={async () => {
            const ok = await copyToClipboard(fullUrl)
            if (ok) showCopied('app')
            else flashCopyErr()
          }}
          className={btnClass}
          aria-label="Bu notun tam uygulama adresini panoya kopyala"
        >
          <Link2 className="h-3.5 w-3.5 stroke-[1.5]" aria-hidden />
          Uygulama bağlantısı
        </button>
        <button
          type="button"
          onClick={async () => {
            const ok = await copyToClipboard(bech)
            if (ok) showCopied('nip19')
            else flashCopyErr()
          }}
          className={btnClass}
          aria-label="note1 Nostr tanımlayıcısını panoya kopyala"
        >
          <Copy className="h-3.5 w-3.5 stroke-[1.5]" aria-hidden />
          note1 (Nostr)
        </button>
      </div>
      {copyErr ? (
        <p className="text-[10px] text-gray-600" role="alert">
          Panoya kopyalanamadı.
        </p>
      ) : null}
      {copied === 'app' ? (
        <p className="text-[10px] text-gray-500" role="status">
          Bağlantı panoya kopyalandı.
        </p>
      ) : null}
      {copied === 'nip19' ? (
        <p className="text-[10px] text-gray-500" role="status">
          note1 panoya kopyalandı.
        </p>
      ) : null}
    </div>
  )
}
