import { useState } from 'react'
import { exportIdentity } from '../services/keyBackupService'

type IdentityExportModalProps = {
  nsec: string
  onClose: () => void
}

/**
 * .txt kimlik dışa aktarma — siyah zemin, metin tabanlı uyarı (Adım 4).
 */
export function IdentityExportModal({
  nsec,
  onClose,
}: IdentityExportModalProps) {
  const [err, setErr] = useState<string | null>(null)

  const onDownload = () => {
    setErr(null)
    try {
      exportIdentity(nsec)
      onClose()
    } catch (e) {
      setErr(
        e instanceof Error
          ? e.message
          : 'İndirme başlatılamadı. Tekrar dene.',
      )
    }
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/80 p-4 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="identity-export-title"
    >
      <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto border border-gray-800 bg-black p-6 text-white rounded-none shadow-none">
        <h2
          id="identity-export-title"
          className="text-sm font-medium uppercase tracking-wide text-white"
        >
          Kimlik yedeği
        </h2>
        <p className="mt-4 text-sm leading-relaxed text-gray-300">
          DİKKAT: İndireceğin bu dosya senin dijital kimliğindir. Kaybedersen
          profiline ve takipçilerine bir daha asla ulaşamazsın. Başkasının eline
          geçerse hesabın çalınır. Lütfen güvenli bir yerde sakla.
        </p>
        {err ? (
          <p className="mt-4 text-xs text-gray-200" role="alert">
            {err}
          </p>
        ) : null}
        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="border border-gray-800 bg-black px-4 py-3 text-xs font-medium uppercase tracking-wide text-white rounded-none"
          >
            İptal
          </button>
          <button
            type="button"
            onClick={onDownload}
            className="border border-gray-800 bg-black px-4 py-3 text-xs font-medium uppercase tracking-wide text-white rounded-none"
          >
            İndir
          </button>
        </div>
      </div>
    </div>
  )
}
