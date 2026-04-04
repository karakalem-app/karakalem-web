import type { AuthUserProfile } from '../stores/authStore'

/** NDK `fetchProfile` sonucu → `authStore` önbelleği (Kind 0). */
export function ndkUserProfileToAuth(
  p: Record<string, string | number | undefined> | null | undefined,
): AuthUserProfile {
  if (!p || typeof p !== 'object') return {}
  const aboutRaw = p.about ?? p.bio
  const about =
    typeof aboutRaw === 'string' ? aboutRaw.trim() || undefined : undefined
  const pic = p.picture ?? p.image
  return {
    displayName:
      typeof p.displayName === 'string' ? p.displayName : undefined,
    name: typeof p.name === 'string' ? p.name : undefined,
    about,
    picture: typeof pic === 'string' ? pic : undefined,
    banner: typeof p.banner === 'string' ? p.banner : undefined,
    website: typeof p.website === 'string' ? p.website : undefined,
    nip05: typeof p.nip05 === 'string' ? p.nip05 : undefined,
    lud16:
      typeof p.lud16 === 'string'
        ? p.lud16
        : typeof (p as { lud06?: string }).lud06 === 'string'
          ? (p as { lud06: string }).lud06
          : undefined,
  }
}
