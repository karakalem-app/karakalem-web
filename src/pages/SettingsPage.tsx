import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CreatorCredit } from '../components/CreatorCredit'
import { SEO } from '../components/SEO'
import { DEFAULT_RELAY_URLS } from '../config/relays'
import { shortPubkey } from '../lib/feedUtils'
import { decodePubkeyFromUserInput, npubRoutePath } from '../lib/npubCodec'
import { resetNdkAfterRelayChange } from '../services/ndkService'
import { useMutedStore } from '../stores/mutedStore'
import { useRelaysStore } from '../stores/relaysStore'

export function SettingsPage() {
  const extraRelayUrls = useRelaysStore((s) => s.extraRelayUrls)
  const disabledDefaultRelayUrls = useRelaysStore(
    (s) => s.disabledDefaultRelayUrls,
  )
  const addRelayUrl = useRelaysStore((s) => s.addRelayUrl)
  const removeRelayUrl = useRelaysStore((s) => s.removeRelayUrl)
  const resetExtraRelays = useRelaysStore((s) => s.resetExtraRelays)
  const toggleDefaultRelay = useRelaysStore((s) => s.toggleDefaultRelay)
  const enableAllDefaultRelays = useRelaysStore(
    (s) => s.enableAllDefaultRelays,
  )

  const disabledDefaultSet = useMemo(
    () => new Set(disabledDefaultRelayUrls.map((u) => u.toLowerCase())),
    [disabledDefaultRelayUrls],
  )

  const mutedPubkeys = useMutedStore((s) => s.mutedPubkeys)
  const mutePubkey = useMutedStore((s) => s.mutePubkey)
  const unmutePubkey = useMutedStore((s) => s.unmutePubkey)
  const clearMuted = useMutedStore((s) => s.clearMuted)

  const [muteAuthorInput, setMuteAuthorInput] = useState('')
  const [input, setInput] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const onAdd = async () => {
    setMsg(null)
    const r = addRelayUrl(input)
    if (!r.ok) {
      setMsg(r.error ?? 'Eklenemedi.')
      return
    }
    setInput('')
    setBusy(true)
    try {
      await resetNdkAfterRelayChange()
      setMsg('Relay eklendi ve bağlantı yenilendi.')
    } catch {
      setMsg('Relay kaydedildi; bağlantı kurulamadı — biraz sonra tekrar dene.')
    } finally {
      setBusy(false)
    }
  }

  const onRemove = async (url: string) => {
    setMsg(null)
    removeRelayUrl(url)
    setBusy(true)
    try {
      await resetNdkAfterRelayChange()
      setMsg('Relay kaldırıldı.')
    } catch {
      setMsg('Liste güncellendi.')
    } finally {
      setBusy(false)
    }
  }

  const onResetExtra = async () => {
    setMsg(null)
    resetExtraRelays()
    setBusy(true)
    try {
      await resetNdkAfterRelayChange()
      setMsg('Ek relay’ler sıfırlandı.')
    } catch {
      setMsg('Liste sıfırlandı.')
    } finally {
      setBusy(false)
    }
  }

  const onToggleDefaultRelay = async (canonicalUrl: string) => {
    setMsg(null)
    toggleDefaultRelay(canonicalUrl)
    setBusy(true)
    try {
      await resetNdkAfterRelayChange()
      setMsg('Relay listesi güncellendi.')
    } catch {
      setMsg('Liste kaydedildi; bağlantı yenilenemedi — biraz sonra dene.')
    } finally {
      setBusy(false)
    }
  }

  const onEnableAllDefaults = async () => {
    setMsg(null)
    enableAllDefaultRelays()
    setBusy(true)
    try {
      await resetNdkAfterRelayChange()
      setMsg('Tüm varsayılan relay’ler açıldı.')
    } catch {
      setMsg('Liste güncellendi.')
    } finally {
      setBusy(false)
    }
  }

  const onAddMutedAuthor = () => {
    setMsg(null)
    const pk = decodePubkeyFromUserInput(muteAuthorInput)
    if (!pk) {
      setMsg(
        'Geçersiz giriş. npub, nprofile veya 64 karakterlik hex pubkey yapıştır.',
      )
      return
    }
    if (useMutedStore.getState().mutedPubkeys.includes(pk)) {
      setMsg('Bu yazar zaten gizli listede.')
      return
    }
    mutePubkey(pk)
    setMuteAuthorInput('')
    setMsg('Yazar gizlendi.')
  }

  return (
    <div className="flex min-h-full flex-col bg-white">
      <SEO
        title="Ayarlar"
        description="Nostr relay listesi: varsayılan wss uçları ve ek relay’ler. Bağlantıyı yenile, ağı özelleştir."
        noindex
      />
      <header className="border-b border-gray-200 px-4 py-4">
        <Link
          to="/profil"
          className="text-xs text-gray-500 hover:text-black"
        >
          ← Profil
        </Link>
        <h1 className="mt-3 text-xl font-medium tracking-tight text-black">
          Ayarlar
        </h1>
        <p className="mt-1 text-xs text-gray-500">
          Relay’ler cihazında saklanır. Varsayılanları listede tutup yalnızca
          istemediklerini kapatabilirsin.
        </p>
      </header>

      <section className="border-b border-gray-200 px-4 py-6">
        <h2 className="text-xs font-medium uppercase tracking-wider text-gray-500">
          Varsayılan relay’ler
        </h2>
        <p className="mt-2 text-xs text-gray-500">
          İşaretli olanlar bağlantı havuzuna dahildir. Snort ve Nostr.band birçok
          ağda WebSocket hatası çıkardığı için ilk kurulumda kapalı; gerekirse
          işaretleyerek aç. Tamamını açmak için aşağıdaki düğmeyi kullan.
        </p>
        <ul className="mt-3 space-y-2 border border-gray-200 divide-y divide-gray-200">
          {DEFAULT_RELAY_URLS.map((u, i) => {
            const enabled = !disabledDefaultSet.has(u.toLowerCase())
            const id = `settings-default-relay-${i}`
            return (
              <li
                key={u}
                className="flex flex-wrap items-start gap-3 px-3 py-2.5"
              >
                <input
                  id={id}
                  type="checkbox"
                  checked={enabled}
                  disabled={busy}
                  onChange={() => void onToggleDefaultRelay(u)}
                  className="mt-0.5 h-4 w-4 shrink-0 border-gray-300"
                />
                <label
                  htmlFor={id}
                  className="min-w-0 flex-1 cursor-pointer font-mono text-[11px] leading-snug text-gray-800"
                >
                  {u}
                </label>
              </li>
            )
          })}
        </ul>
        {disabledDefaultRelayUrls.length > 0 ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void onEnableAllDefaults()}
            className="mt-4 border border-gray-300 bg-white px-3 py-2 text-xs font-medium text-black hover:border-black disabled:opacity-40"
          >
            Tüm varsayılanları aç
          </button>
        ) : null}
      </section>

      <section className="px-4 py-6">
        <h2 className="text-xs font-medium uppercase tracking-wider text-gray-500">
          Ek relay’ler
        </h2>
        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void onAdd()
          }}
          aria-label="Ek relay ekle"
        >
          <label htmlFor="settings-extra-relay-url" className="sr-only">
            Ek relay WebSocket adresi (wss)
          </label>
          <input
            id="settings-extra-relay-url"
            type="url"
            inputMode="url"
            name="extra_relay_url"
            autoComplete="url"
            placeholder="wss://…"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            className="min-w-0 flex-1 border border-gray-300 px-3 py-2 font-mono text-xs text-black placeholder:text-gray-400"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            className="shrink-0 border border-black bg-black px-3 py-2 text-xs font-medium text-white disabled:opacity-40"
          >
            Ekle
          </button>
        </form>

        {extraRelayUrls.length === 0 ? (
          <p className="mt-4 text-sm text-gray-500">Henüz ek relay yok.</p>
        ) : (
          <ul className="mt-4 divide-y divide-gray-200 border border-gray-200">
            {extraRelayUrls.map((u) => (
              <li
                key={u}
                className="flex items-center justify-between gap-2 px-3 py-2"
              >
                <span className="break-all font-mono text-[11px] text-gray-700">
                  {u}
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void onRemove(u)}
                  aria-label={`Relay kaldır: ${u}`}
                  className="shrink-0 text-[10px] font-medium uppercase tracking-wide text-gray-500 hover:text-black"
                >
                  Kaldır
                </button>
              </li>
            ))}
          </ul>
        )}

        {extraRelayUrls.length > 0 ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void onResetExtra()}
            aria-label="Listeye eklediğin tüm ek relay adreslerini kaldır"
            className="mt-4 border border-gray-300 bg-white px-3 py-2 text-xs font-medium text-black hover:border-black disabled:opacity-40"
          >
            Tüm ek relay’leri sıfırla
          </button>
        ) : null}

        {msg ? (
          <p className="mt-4 text-xs text-gray-600" role="status">
            {msg}
          </p>
        ) : null}
      </section>

      <section className="border-t border-gray-200 px-4 py-6">
        <h2 className="text-xs font-medium uppercase tracking-wider text-gray-500">
          Gizlenen yazarlar
        </h2>
        <p className="mt-2 text-xs text-gray-500">
          Keşfet ve ana akışta bu yazarların notları gösterilmez; yalnızca bu cihazda
          saklanır. Gönderi kartındaki &quot;Gizle&quot; veya aşağıya npub / hex yapıştırarak
          ekleyebilirsin (oturum gerekmez).
        </p>
        <div className="mt-4 flex flex-wrap items-end gap-2">
          <div className="min-w-0 flex-1">
            <label
              htmlFor="settings-mute-author-input"
              className="sr-only"
            >
              Gizlenecek yazar npub veya hex pubkey
            </label>
            <input
              id="settings-mute-author-input"
              type="text"
              value={muteAuthorInput}
              onChange={(e) => setMuteAuthorInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') onAddMutedAuthor()
              }}
              placeholder="npub1… veya hex pubkey"
              autoComplete="off"
              spellCheck={false}
              className="w-full min-w-0 border border-gray-300 bg-white px-3 py-2 font-mono text-[11px] text-black placeholder:text-gray-400 focus:border-black focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={onAddMutedAuthor}
            className="shrink-0 border border-gray-300 bg-white px-3 py-2 text-xs font-medium text-black hover:border-black"
          >
            Gizle
          </button>
        </div>
        {mutedPubkeys.length === 0 ? (
          <p className="mt-4 text-sm text-gray-500">Henüz gizlenen yazar yok.</p>
        ) : (
          <ul className="mt-4 divide-y divide-gray-200 border border-gray-200">
            {mutedPubkeys.map((pk) => (
              <li
                key={pk}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
              >
                <div className="min-w-0">
                  <Link
                    to={npubRoutePath(pk)}
                    className="font-mono text-[11px] text-gray-700 hover:underline"
                  >
                    {shortPubkey(pk)}
                  </Link>
                </div>
                <button
                  type="button"
                  onClick={() => unmutePubkey(pk)}
                  className="shrink-0 text-[10px] font-medium uppercase tracking-wide text-gray-500 hover:text-black"
                >
                  Gizlemeyi kaldır
                </button>
              </li>
            ))}
          </ul>
        )}
        {mutedPubkeys.length > 0 ? (
          <button
            type="button"
            onClick={() => clearMuted()}
            className="mt-4 border border-gray-300 bg-white px-3 py-2 text-xs font-medium text-black hover:border-black"
          >
            Tüm gizlemeleri temizle
          </button>
        ) : null}
      </section>

      <section
        className="border-t border-gray-200 px-4 py-8"
        aria-label="karakalem"
      >
        <CreatorCredit />
      </section>
    </div>
  )
}
