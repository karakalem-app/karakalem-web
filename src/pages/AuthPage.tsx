import {
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { CreatorCredit } from '../components/CreatorCredit'
import { SEO } from '../components/SEO'
import { getPostAuthNavigateTarget } from '../lib/authRedirect'
import { normalizePubkeyHex } from '../lib/pubkeyNormalize'
import { ndkUserProfileToAuth } from '../lib/ndkProfileToAuth'
import {
  ensureNdkConnected,
  explicitRelaySubscriptionOpts,
  getNdk,
} from '../services/ndkService'
import { importIdentity } from '../services/keyBackupService'
import { useAuthStore } from '../stores/authStore'
import { useSessionStore } from '../stores/sessionStore'

/**
 * nsec ile giriş — metin, .txt yedek veya anonim üretim.
 * Tema: AppLayout ile uyumlu açık yüzey; rounded yok.
 */
const NSEC_FILE_INPUT_ID = 'karakalem-nsec-backup-file'
const PROFILE_PREFETCH_MS = 12_000

/** Oturum açıldıktan sonra profili arka planda doldurur; relay takılırsa zaman aşımıyla bırakır. */
function prefetchProfileInBackground(): void {
  const pk = normalizePubkeyHex(useSessionStore.getState().pubkeyHex)
  if (!pk) return
  void useSessionStore.getState().connectRelays().catch(() => {})
  void ensureNdkConnected().catch(() => {})
  void (async () => {
    try {
      const ndk = getNdk()
      const user = ndk.getUser({ pubkey: pk })
      const p = await Promise.race([
        user.fetchProfile({
          closeOnEose: true,
          ...explicitRelaySubscriptionOpts(),
        }),
        new Promise<null>((resolve) =>
          window.setTimeout(() => resolve(null), PROFILE_PREFETCH_MS),
        ),
      ]).catch(() => null)
      const mapped = ndkUserProfileToAuth(
        p != null && typeof p === 'object'
          ? (p as Record<string, string | number | undefined>)
          : undefined,
      )
      useAuthStore.getState().setCachedUserProfile(pk, mapped)
    } catch {
      useAuthStore.getState().setCachedUserProfile(pk, {})
    }
  })()
}

export function AuthPage() {
  const location = useLocation()
  /**
   * `input.value = ''` temizliği birçok tarayıcıda boş `change` tetikler; bunu
   * başarılı içe aktarım sonrası "Dosya seçilmedi" sanılmasın diye yutuyoruz.
   */
  const suppressNextEmptyFileChangeRef = useRef(false)

  const nsec = useSessionStore((s) => s.nsec)
  const createAnonymousIdentity = useSessionStore(
    (s) => s.createAnonymousIdentity,
  )
  const setNsec = useSessionStore((s) => s.setNsec)
  const [importValue, setImportValue] = useState('')
  const [importErr, setImportErr] = useState<string | null>(null)

  if (nsec) {
    const target = getPostAuthNavigateTarget(location.state)
    return (
      <Navigate
        to={target.to}
        replace
        state={target.state}
      />
    )
  }

  const onStart = () => {
    setImportErr(null)
    createAnonymousIdentity()
    queueMicrotask(() => prefetchProfileInBackground())
  }

  const onImportNsec = () => {
    setImportErr(null)
    const trimmed = importValue.trim()
    if (!trimmed) {
      setImportErr('nsec metnini yapıştır.')
      return
    }
    try {
      setNsec(trimmed)
    } catch {
      setImportErr(
        'Geçersiz nsec. Başında sonunda fazladan boşluk veya eksik karakter olabilir.',
      )
      return
    }
    queueMicrotask(() => prefetchProfileInBackground())
  }

  const onFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target
    const file = input.files?.[0]
    if (!file) {
      if (suppressNextEmptyFileChangeRef.current) {
        suppressNextEmptyFileChangeRef.current = false
        return
      }
      return
    }
    setImportErr(null)
    void (async () => {
      try {
        const nsecFromFile = await importIdentity(file)
        setNsec(nsecFromFile)
        queueMicrotask(() => prefetchProfileInBackground())
      } catch (err) {
        setImportErr(
          err instanceof Error ? err.message : 'Dosya içe aktarılamadı.',
        )
      } finally {
        suppressNextEmptyFileChangeRef.current = true
        input.value = ''
      }
    })()
  }

  const onImportKeyDown = (e: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Enter' || !(e.metaKey || e.ctrlKey)) return
    e.preventDefault()
    onImportNsec()
  }

  const fieldClass =
    'w-full resize-y border border-gray-300 bg-white px-3 py-2 font-mono text-xs text-black placeholder:text-gray-400 rounded-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black'
  const btnPrimaryClass =
    'w-full border border-black bg-black py-4 text-center text-sm font-medium tracking-wide text-white transition-colors hover:bg-gray-900 rounded-none disabled:opacity-50 disabled:pointer-events-none'
  const btnSecondaryClass =
    'w-full border border-gray-300 bg-white py-3 text-center text-xs font-medium text-black transition-colors hover:border-black rounded-none disabled:opacity-50 disabled:pointer-events-none'

  return (
    <div className="min-h-dvh bg-white px-6 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(2rem,env(safe-area-inset-top))] text-black">
      <SEO
        title="Giriş"
        description="Nostr anahtarı oluştur veya nsec içe aktar. Kayıt yok; kimlik yalnızca cihazında — merkeziyetsiz giriş."
        noindex
      />
      <div className="mx-auto flex w-full max-w-sm flex-col gap-10 py-4 sm:gap-12 sm:py-8">
        <header className="space-y-4 text-center">
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-gray-500">
            Nostr · istemci tarafı
          </p>
          <h1 className="text-4xl font-medium tracking-tight text-black sm:text-5xl">
            karakalem
          </h1>
          <p className="mx-auto max-w-xs text-sm leading-relaxed text-gray-600">
            Sunucu yok, kayıt yok. Kimliğin yalnızca bu cihazda oluşturulan bir
            anahtar çiftidir; biz veri toplamıyoruz.
          </p>
        </header>

        <div className="space-y-6">
          <button
            type="button"
            onClick={onStart}
            className={btnPrimaryClass}
          >
            Anonim kimlik oluştur
          </button>

          <label
            className={`${btnSecondaryClass} block cursor-pointer`}
            htmlFor={NSEC_FILE_INPUT_ID}
          >
            <input
              id={NSEC_FILE_INPUT_ID}
              name="nostr_identity_backup"
              type="file"
              accept=".txt,text/plain,application/octet-stream,*/*"
              className="sr-only"
              aria-label="nsec yedek dosyası seç"
              onChange={onFileChange}
            />
            Yedek dosyası ile giriş yap (.txt)
          </label>

          <div className="border-t border-gray-200 pt-6">
            <label
              htmlFor="auth-nsec-paste"
              className="mt-3 block cursor-text text-center text-xs font-medium uppercase tracking-wider text-gray-500"
            >
              veya nsec yapıştır
            </label>
            <textarea
              id="auth-nsec-paste"
              name="nostr_nsec"
              value={importValue}
              onChange={(e) => setImportValue(e.target.value)}
              onKeyDown={onImportKeyDown}
              placeholder="nsec1…"
              rows={3}
              autoComplete="off"
              spellCheck={false}
              className={`${fieldClass} mt-2`}
            />
            {importErr ? (
              <p className="mt-2 text-xs text-red-800" role="alert">
                {importErr}
              </p>
            ) : null}
            <button
              type="button"
              onClick={onImportNsec}
              title="⌘ veya Ctrl + Enter"
              className={`${btnSecondaryClass} mt-3`}
            >
              Bu nsec ile devam et
            </button>
          </div>
        </div>

        <div className="space-y-3 border-t border-gray-200 pt-5">
          <p className="text-center text-xs leading-relaxed text-gray-600">
            Devam ederek anahtarının tarayıcıda (localStorage) saklanacağını
            kabul etmiş olursun. Anahtarını yedeklemezsen bu oturumu
            kaybedersin.
          </p>
          <CreatorCredit variant="auth" />
        </div>
      </div>
    </div>
  )
}
