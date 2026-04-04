import { normalizePubkeyHex } from '../lib/pubkeyNormalize'
import {
  ensureNdkConnected,
  explicitRelaySubscriptionOpts,
  getNdk,
  NDK_FETCH_TIMEOUT_MS,
  NDK_PUBLISH_TIMEOUT_MS,
  raceWithTimeout,
} from './ndkService'

export type Kind0FormValues = {
  displayName: string
  /** Nostr `name` (kısa kullanıcı adı). */
  name: string
  about: string
  picture: string
  /** Kind 0 `banner` (geniş kapak görseli). */
  banner: string
  website: string
  nip05: string
}

/**
 * Relay’deki Kind 0 ile birleştirir; gönderilen alanlar güncellenir, boş string silinir.
 */
export async function publishKind0Profile(
  pubkeyHex: string,
  values: Kind0FormValues,
): Promise<void> {
  const pk = normalizePubkeyHex(pubkeyHex)
  if (!pk) {
    throw new Error('Oturum pubkey’i bulunamadı.')
  }

  const pic = values.picture.trim()
  if (pic && !/^https?:\/\//i.test(pic)) {
    throw new Error(
      'Profil görseli adresi http:// veya https:// ile başlamalı.',
    )
  }

  const banner = values.banner.trim()
  if (banner && !/^https?:\/\//i.test(banner)) {
    throw new Error('Kapak (banner) adresi http:// veya https:// ile başlamalı.')
  }

  const website = values.website.trim()
  if (website && !/^https?:\/\//i.test(website)) {
    throw new Error('Web sitesi http:// veya https:// ile başlamalı.')
  }

  const nip05 = values.nip05.trim()
  if (nip05 && !/^[^\s@]+@[^\s@]+$/.test(nip05)) {
    throw new Error(
      'NIP-05 genelde e-posta biçimindedir: kullanici@alanadi.com',
    )
  }

  await ensureNdkConnected()
  const ndk = getNdk()
  ndk.assertSigner()

  const user = ndk.getUser({ pubkey: pk })
  const fetched = await raceWithTimeout(
    user.fetchProfile({
      closeOnEose: true,
      ...explicitRelaySubscriptionOpts(),
    }),
    NDK_FETCH_TIMEOUT_MS,
    'Profil okuma zaman aşımı.',
  ).catch(() => null)

  const cleaned: Record<string, string | number | undefined> = {}
  if (fetched && typeof fetched === 'object') {
    for (const [k, v] of Object.entries(fetched)) {
      if (k === 'profileEvent' || k === 'created_at') continue
      if (v === undefined || v === null) continue
      cleaned[k] = v as string | number
    }
  }

  delete cleaned.bio

  const dName = values.displayName.trim()
  const n = values.name.trim()
  const a = values.about.trim()

  if (dName) cleaned.displayName = dName
  else delete cleaned.displayName

  if (n) cleaned.name = n
  else delete cleaned.name

  if (a) cleaned.about = a
  else delete cleaned.about

  if (pic) {
    cleaned.picture = pic
    delete cleaned.image
  } else {
    delete cleaned.picture
    delete cleaned.image
  }

  if (banner) cleaned.banner = banner
  else delete cleaned.banner

  if (website) cleaned.website = website
  else delete cleaned.website

  if (nip05) cleaned.nip05 = nip05
  else delete cleaned.nip05

  user.profile = cleaned as NonNullable<(typeof user)['profile']>
  await raceWithTimeout(
    user.publish(),
    NDK_PUBLISH_TIMEOUT_MS,
    'Profil yayını zaman aşımı. Relay’lere ulaşılamıyor olabilir.',
  )
}
