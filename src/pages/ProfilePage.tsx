import { RefreshCw, UserRound } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { AuthorNotesFeed } from '../components/AuthorNotesFeed'
import { Composer } from '../components/Composer'
import { IdentityExportModal } from '../components/IdentityExportModal'
import { NsecBackupModal } from '../components/NsecBackupModal'
import { ProfileCopyActions } from '../components/ProfileCopyActions'
import { RemoteAvatar } from '../components/RemoteAvatar'
import { SEO } from '../components/SEO'
import { shortPubkey } from '../lib/feedUtils'
import { normalizePubkeyHex } from '../lib/pubkeyNormalize'
import { truncateMeta } from '../lib/seoMeta'
import { npubRoutePath } from '../lib/npubCodec'
import { publishKind0Profile } from '../services/publishKind0Profile'
import {
  ensureNdkConnected,
  explicitRelaySubscriptionOpts,
  getNdk,
} from '../services/ndkService'
import { useConsumeReplyToLocationState } from '../hooks/useConsumeReplyToLocationState'
import { useRegisterPullRefresh } from '../hooks/useRegisterPullRefresh'
import { useAuthStore } from '../stores/authStore'
import type { ComposerReplyTarget } from '../lib/composerReply'
import { useSessionStore } from '../stores/sessionStore'

/** Relay’den gelen Kind 0 ham alanları (başlıkta birleştirilir). */
type HeaderProfile = {
  displayName?: string
  name?: string
  picture?: string
  banner?: string
  about?: string
  website?: string
  nip05?: string
}

const fieldClass =
  'w-full border border-gray-300 bg-white px-3 py-2 font-mono text-xs text-black placeholder:text-gray-400 rounded-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black disabled:opacity-50'

export function ProfilePage() {
  const location = useLocation()
  const npub = useSessionStore((s) => s.npub)
  const nsec = useSessionStore((s) => s.nsec)
  const pubkeyHex = useSessionStore((s) => s.pubkeyHex)
  const clearSession = useSessionStore((s) => s.clearSession)
  const [replyTarget, setReplyTarget] = useState<ComposerReplyTarget | null>(
    null,
  )
  useConsumeReplyToLocationState(setReplyTarget)

  const [header, setHeader] = useState<HeaderProfile | null>(null)
  const [showExportModal, setShowExportModal] = useState(false)
  const [showNsecModal, setShowNsecModal] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const [displayNameInput, setDisplayNameInput] = useState('')
  const [nameInput, setNameInput] = useState('')
  const [aboutInput, setAboutInput] = useState('')
  const [avatarUrlInput, setAvatarUrlInput] = useState('')
  const [websiteInput, setWebsiteInput] = useState('')
  const [nip05Input, setNip05Input] = useState('')
  const [bannerInput, setBannerInput] = useState('')
  const [saveProfileMsg, setSaveProfileMsg] = useState<string | null>(null)
  const [saveProfileBusy, setSaveProfileBusy] = useState(false)

  const cachedProfile = useAuthStore((s) =>
    pubkeyHex && s.isProfileCacheForPubkey(pubkeyHex) ? s.userProfile : null,
  )

  const bumpFeed = useCallback(() => setRefreshKey((k) => k + 1), [])
  useRegisterPullRefresh(bumpFeed)

  useEffect(() => {
    if (!pubkeyHex) {
      const id = window.setTimeout(() => setHeader(null), 0)
      return () => clearTimeout(id)
    }
    let cancelled = false

    void (async () => {
      try {
        const pk = normalizePubkeyHex(pubkeyHex)
        if (!pk) return
        const ndk = getNdk()
        await ensureNdkConnected()
        const user = ndk.getUser({ pubkey: pk })
        const p = await user.fetchProfile({
          closeOnEose: true,
          ...explicitRelaySubscriptionOpts(),
        })
        if (cancelled) return
        if (!p) {
          setHeader({})
          return
        }
        const about = p.about?.trim() || p.bio?.trim()
        setHeader({
          displayName: p.displayName ? String(p.displayName).trim() : undefined,
          name: p.name ? String(p.name).trim() : undefined,
          picture: p.picture || p.image ? String(p.picture || p.image) : undefined,
          banner: p.banner ? String(p.banner).trim() : undefined,
          about: about || undefined,
          website: p.website ? String(p.website).trim() : undefined,
          nip05: p.nip05 ? String(p.nip05).trim() : undefined,
        })
      } catch {
        if (!cancelled) setHeader({})
      }
    })()

    return () => {
      cancelled = true
    }
  }, [pubkeyHex, refreshKey])

  const headerReady = header !== null
  const display = headerReady
    ? (header.displayName?.trim() ||
        header.name?.trim() ||
        (pubkeyHex ? shortPubkey(pubkeyHex) : '—'))
    : (cachedProfile?.displayName?.trim() ||
        cachedProfile?.name?.trim() ||
        (pubkeyHex ? shortPubkey(pubkeyHex) : '—'))
  const pic = headerReady ? header.picture : cachedProfile?.picture
  const aboutText = headerReady ? header.about : cachedProfile?.about
  const websiteText = headerReady ? header.website : cachedProfile?.website
  const nip05Text = headerReady ? header.nip05 : cachedProfile?.nip05
  const bannerUrl = headerReady ? header.banner : cachedProfile?.banner

  useEffect(() => {
    const d = headerReady
      ? header.displayName?.trim() || ''
      : cachedProfile?.displayName?.trim() || ''
    const n = headerReady
      ? header.name?.trim() || ''
      : cachedProfile?.name?.trim() || ''
    const a = headerReady
      ? header.about?.trim() || ''
      : cachedProfile?.about?.trim() || ''
    const p = headerReady
      ? header.picture?.trim() || ''
      : cachedProfile?.picture?.trim() || ''
    const w = headerReady
      ? header.website?.trim() || ''
      : cachedProfile?.website?.trim() || ''
    const nip = headerReady
      ? header.nip05?.trim() || ''
      : cachedProfile?.nip05?.trim() || ''
    const b = headerReady
      ? header.banner?.trim() || ''
      : cachedProfile?.banner?.trim() || ''
    setDisplayNameInput(d)
    setNameInput(n)
    setAboutInput(a)
    setAvatarUrlInput(p)
    setWebsiteInput(w)
    setNip05Input(nip)
    setBannerInput(b)
  }, [
    headerReady,
    header?.displayName,
    header?.name,
    header?.about,
    header?.picture,
    header?.banner,
    header?.website,
    header?.nip05,
    cachedProfile?.displayName,
    cachedProfile?.name,
    cachedProfile?.about,
    cachedProfile?.picture,
    cachedProfile?.banner,
    cachedProfile?.website,
    cachedProfile?.nip05,
    pubkeyHex,
    refreshKey,
  ])

  const onSaveKind0 = async () => {
    if (!pubkeyHex || saveProfileBusy) return
    setSaveProfileMsg(null)
    setSaveProfileBusy(true)
    try {
      await publishKind0Profile(pubkeyHex, {
        displayName: displayNameInput,
        name: nameInput,
        about: aboutInput,
        picture: avatarUrlInput,
        banner: bannerInput,
        website: websiteInput,
        nip05: nip05Input,
      })
      const auth = useAuthStore.getState()
      if (auth.isProfileCacheForPubkey(pubkeyHex)) {
        const next = {
          displayName: displayNameInput.trim() || undefined,
          name: nameInput.trim() || undefined,
          about: aboutInput.trim() || undefined,
          picture: avatarUrlInput.trim() || undefined,
          banner: bannerInput.trim() || undefined,
          website: websiteInput.trim() || undefined,
          nip05: nip05Input.trim() || undefined,
        }
        if (auth.userProfile) {
          auth.patchCachedUserProfile(next)
        } else {
          auth.setCachedUserProfile(pubkeyHex, next)
        }
      }
      bumpFeed()
      setSaveProfileMsg('Profil relay’lere yayınlandı.')
    } catch (e) {
      setSaveProfileMsg(
        e instanceof Error ? e.message : 'Yayınlanamadı. Relay veya imza hatası.',
      )
    } finally {
      setSaveProfileBusy(false)
    }
  }

  const profileDesc = aboutText
    ? truncateMeta(`${display} — ${aboutText}`, 160)
    : `${display} — Nostr profilin, npub paylaşımı ve gönderilerin (karakalem).`

  const saveErrVisual =
    saveProfileMsg &&
    (saveProfileMsg.includes('Yayınlanamadı') ||
      saveProfileMsg.includes('http') ||
      saveProfileMsg.includes('HTTPS') ||
      saveProfileMsg.includes('NIP-05') ||
      saveProfileMsg.includes('Web sitesi') ||
      saveProfileMsg.includes('Kapak'))

  return (
    <div className="flex min-h-full flex-col bg-white">
      <SEO
        title="Profil"
        description={profileDesc}
        ogImage={pic}
      />
      {showExportModal && nsec ? (
        <IdentityExportModal
          nsec={nsec}
          onClose={() => setShowExportModal(false)}
        />
      ) : null}
      {showNsecModal && nsec ? (
        <NsecBackupModal nsec={nsec} onClose={() => setShowNsecModal(false)} />
      ) : null}
      {bannerUrl && /^https?:\/\//i.test(bannerUrl) ? (
        <div className="relative h-28 w-full overflow-hidden bg-gray-100">
          <img
            key={`${bannerUrl}-${refreshKey}`}
            src={bannerUrl}
            alt=""
            className="h-full w-full object-cover"
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={(e) => {
              e.currentTarget.style.visibility = 'hidden'
            }}
          />
        </div>
      ) : null}
      <header className="border-b border-gray-200 px-4 py-6">
        <div className="flex gap-4">
          {pic ? (
            <RemoteAvatar
              key={`${pic}-${refreshKey}`}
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
              {npub ?? '—'}
            </p>
            {npub && pubkeyHex ? (
              <ProfileCopyActions
                npub={npub}
                profilePath={npubRoutePath(pubkeyHex)}
              />
            ) : null}
          </div>
        </div>
        {aboutText ? (
          <p className="mt-4 text-sm leading-relaxed text-gray-600">
            {aboutText}
          </p>
        ) : null}
        {websiteText && /^https?:\/\//i.test(websiteText) ? (
          <p className="mt-2">
            <a
              href={websiteText}
              target="_blank"
              rel="noopener noreferrer"
              className="break-all text-xs font-mono text-gray-600 underline decoration-gray-300 underline-offset-2 hover:text-black"
            >
              {websiteText}
            </a>
          </p>
        ) : null}
        {nip05Text ? (
          <p className="mt-1 font-mono text-[11px] text-gray-500">
            NIP-05: {nip05Text}
          </p>
        ) : null}
      </header>

      {pubkeyHex ? (
        <section
          aria-labelledby="kind0-profile-heading"
          className="border-b border-gray-200 bg-white px-4 py-6 text-black"
        >
          <h2
            id="kind0-profile-heading"
            className="text-xs font-medium uppercase tracking-wider text-gray-500"
          >
            Profil (Kind 0)
          </h2>
          <p className="mt-2 text-[11px] leading-relaxed text-gray-600">
            Bu alanlar Nostr profiline yazılır; nsec yedeğine eklenmez. Boş
            bıraktığın alan relay’deki profilden kaldırılır.
          </p>

          <label
            htmlFor="kind0-display-name"
            className="mt-4 block text-[10px] font-medium uppercase tracking-wide text-gray-500"
          >
            Görünen ad
          </label>
          <input
            id="kind0-display-name"
            name="display_name"
            type="text"
            value={displayNameInput}
            onChange={(e) => setDisplayNameInput(e.target.value)}
            disabled={saveProfileBusy}
            className={`${fieldClass} mt-2`}
            autoComplete="nickname"
          />

          <label
            htmlFor="kind0-nostr-name"
            className="mt-4 block text-[10px] font-medium uppercase tracking-wide text-gray-500"
          >
            Kullanıcı adı (name)
          </label>
          <input
            id="kind0-nostr-name"
            name="nostr_name"
            type="text"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            disabled={saveProfileBusy}
            className={`${fieldClass} mt-2`}
            autoComplete="username"
          />

          <label
            htmlFor="kind0-about"
            className="mt-4 block text-[10px] font-medium uppercase tracking-wide text-gray-500"
          >
            Hakkında
          </label>
          <textarea
            id="kind0-about"
            name="about"
            value={aboutInput}
            onChange={(e) => setAboutInput(e.target.value)}
            rows={3}
            disabled={saveProfileBusy}
            className={`${fieldClass} mt-2 resize-y`}
            autoComplete="off"
          />

          <label
            htmlFor="kind0-avatar-url"
            className="mt-4 block text-[10px] font-medium uppercase tracking-wide text-gray-500"
          >
            Profil görseli URL (https)
          </label>
          <input
            id="kind0-avatar-url"
            name="avatar_url"
            type="url"
            inputMode="url"
            autoComplete="off"
            value={avatarUrlInput}
            onChange={(e) => setAvatarUrlInput(e.target.value)}
            placeholder="https://…"
            disabled={saveProfileBusy}
            className={`${fieldClass} mt-2`}
          />

          <label
            htmlFor="kind0-banner-url"
            className="mt-4 block text-[10px] font-medium uppercase tracking-wide text-gray-500"
          >
            Kapak görseli — banner (https)
          </label>
          <input
            id="kind0-banner-url"
            name="banner_url"
            type="url"
            inputMode="url"
            autoComplete="off"
            value={bannerInput}
            onChange={(e) => setBannerInput(e.target.value)}
            placeholder="https://…"
            disabled={saveProfileBusy}
            className={`${fieldClass} mt-2`}
          />

          <label
            htmlFor="kind0-website"
            className="mt-4 block text-[10px] font-medium uppercase tracking-wide text-gray-500"
          >
            Web sitesi (https)
          </label>
          <input
            id="kind0-website"
            name="website_url"
            type="url"
            inputMode="url"
            autoComplete="url"
            value={websiteInput}
            onChange={(e) => setWebsiteInput(e.target.value)}
            placeholder="https://…"
            disabled={saveProfileBusy}
            className={`${fieldClass} mt-2`}
          />

          <label
            htmlFor="kind0-nip05"
            className="mt-4 block text-[10px] font-medium uppercase tracking-wide text-gray-500"
          >
            NIP-05 (doğrulanabilir adres)
          </label>
          <input
            id="kind0-nip05"
            name="nip05"
            type="text"
            inputMode="email"
            autoComplete="email"
            value={nip05Input}
            onChange={(e) => setNip05Input(e.target.value)}
            placeholder="kullanici@alanadi.com"
            disabled={saveProfileBusy}
            className={`${fieldClass} mt-2`}
          />

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void onSaveKind0()}
              disabled={saveProfileBusy}
              className="border border-gray-300 bg-white px-4 py-2 text-xs font-medium uppercase tracking-wide text-black transition-colors hover:border-black disabled:opacity-40"
            >
              Kaydet
            </button>
            {saveProfileBusy ? (
              <span className="text-[11px] text-gray-500" role="status">
                Lütfen bekleyin…
              </span>
            ) : null}
          </div>
          {saveProfileMsg ? (
            <p
              className={`mt-3 text-xs ${saveErrVisual ? 'text-red-800' : 'text-gray-600'}`}
              role={saveErrVisual ? 'alert' : 'status'}
            >
              {saveProfileMsg}
            </p>
          ) : null}
        </section>
      ) : null}

      <section aria-labelledby="profile-posts-heading">
        <div className="flex items-center justify-between gap-3 border-b border-gray-200 px-4 py-3">
          <h2
            id="profile-posts-heading"
            className="text-xs font-medium uppercase tracking-wider text-gray-500"
          >
            Gönderilerin
          </h2>
          {pubkeyHex ? (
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
        {nsec ? (
          <Composer
            onPosted={bumpFeed}
            replyTarget={replyTarget}
            onClearReply={() => setReplyTarget(null)}
          />
        ) : null}
        {pubkeyHex ? (
          <AuthorNotesFeed
            authorPubkeyHex={pubkeyHex}
            refreshToken={refreshKey}
            onRetry={bumpFeed}
            replyComposerPath={location.pathname}
            onReplyInPlace={setReplyTarget}
          />
        ) : (
          <p className="px-4 py-8 text-sm text-gray-500">Oturum anahtarı yok.</p>
        )}
      </section>

      <div className="mt-auto border-t border-gray-200 px-4 py-8 space-y-4">
        <div className="flex flex-wrap gap-2">
          <Link
            to="/profil/ayarlar"
            className="inline-flex border border-gray-300 bg-white px-4 py-2 text-xs font-medium text-black transition-colors hover:border-black"
          >
            Relay ayarları
          </Link>
          {nsec ? (
            <>
              <button
                type="button"
                onClick={() => setShowExportModal(true)}
                className="border border-gray-300 bg-white px-4 py-2 text-xs font-medium text-black transition-colors hover:border-black"
              >
                Kimlik yedeği (.txt)
              </button>
              <button
                type="button"
                onClick={() => setShowNsecModal(true)}
                className="border border-gray-300 bg-white px-4 py-2 text-xs font-medium text-black transition-colors hover:border-black"
              >
                nsec’i göster (çift onay)
              </button>
            </>
          ) : null}
        </div>
        <button
          type="button"
          onClick={() => clearSession()}
          className="border border-gray-300 bg-white px-4 py-2 text-xs font-medium text-black transition-colors hover:border-black"
        >
          Oturumu kapat
        </button>
        <p className="mt-4 max-w-sm text-xs leading-relaxed text-gray-400">
          Oturumu kapatınca bu cihazdaki nsec silinir; yedeklemediysen hesabına
          bir daha erişemezsin.
        </p>
      </div>
    </div>
  )
}
