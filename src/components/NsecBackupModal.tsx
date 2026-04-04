import { useState } from 'react'
import { copyToClipboard } from '../lib/copyToClipboard'

type NsecBackupModalProps = {
  nsec: string
  onClose: () => void
}

/**
 * Çift onaylı nsec gösterimi — panoya kopyalama (kimlik yönetimi).
 * Tema: siyah / gray-800, rounded-none (Karakalem monokrom).
 */
export function NsecBackupModal({ nsec, onClose }: NsecBackupModalProps) {
  const [step, setStep] = useState<1 | 2>(1)
  const [checked, setChecked] = useState(false)
  const [copied, setCopied] = useState(false)
  const [copyErr, setCopyErr] = useState(false)

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/80 p-4 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="nsec-backup-title"
    >
      <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto border border-gray-800 bg-black p-5 text-white rounded-none">
        <h2
          id="nsec-backup-title"
          className="text-base font-medium text-white"
        >
          {step === 1 ? 'nsec yedeği' : 'Anahtarın'}
        </h2>

        {step === 1 ? (
          <>
            <p className="mt-3 text-sm leading-relaxed text-gray-300">
              nsec, hesabının tam kontrolüdür. Paylaşırsan veya biri görürse
              hesabın çalınabilir. Yalnızca güvendiğin bir yerde (şifre yöneticisi,
              kasa) sakla; ekran görüntüsü alma.
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={onClose}
                className="border border-gray-800 bg-black px-4 py-2 text-xs font-medium text-white rounded-none"
              >
                Vazgeç
              </button>
              <button
                type="button"
                onClick={() => setStep(2)}
                className="border border-gray-800 bg-black px-4 py-2 text-xs font-medium text-white rounded-none"
              >
                Anladım, devam
              </button>
            </div>
          </>
        ) : (
          <>
            <label
              htmlFor="nsec-backup-consent"
              className="mt-4 flex cursor-pointer items-start gap-2 text-sm text-gray-300"
            >
              <input
                id="nsec-backup-consent"
                name="nsec_backup_consent"
                type="checkbox"
                checked={checked}
                onChange={(e) => setChecked(e.target.checked)}
                className="mt-1 border-gray-800 bg-black accent-white rounded-none"
              />
              <span>
                Bu anahtarı güvenli bir yere kopyalayacağım; başkasıyla
                paylaşmayacağım.
              </span>
            </label>
            <div className="mt-4 border border-gray-800 bg-black p-3 rounded-none">
              <p className="break-all font-mono text-[11px] leading-relaxed text-gray-200">
                {nsec}
              </p>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!checked}
                onClick={async () => {
                  if (!checked) return
                  const ok = await copyToClipboard(nsec)
                  if (ok) {
                    setCopyErr(false)
                    setCopied(true)
                    window.setTimeout(() => setCopied(false), 2000)
                  } else {
                    setCopyErr(true)
                    window.setTimeout(() => setCopyErr(false), 2500)
                  }
                }}
                aria-label="nsec anahtarını panoya kopyala"
                className="border border-gray-800 bg-black px-4 py-2 text-xs font-medium text-white disabled:opacity-40 rounded-none"
              >
                Panoya kopyala
              </button>
              {copied ? (
                <span className="self-center text-xs text-gray-400" role="status">
                  Kopyalandı
                </span>
              ) : null}
              {copyErr ? (
                <span className="self-center text-xs text-gray-300" role="alert">
                  Kopyalanamadı.
                </span>
              ) : null}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="mt-6 w-full border border-gray-800 bg-black px-4 py-2 text-xs font-medium text-white rounded-none"
            >
              Kapat
            </button>
          </>
        )}
      </div>
    </div>
  )
}
