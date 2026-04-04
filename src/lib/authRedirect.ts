import { isComposerReplyTarget, type ComposerReplyTarget } from './composerReply'
import { internalPathnameOnly, normalizeAppPathname } from './internalPath'

/**
 * Üst düzey `Composer`’ın bağlı olduğu sayfa pathname’leri
 * (`App.tsx` rotaları ile uyumlu; yeni composer sayfası eklenince burayı güncelle).
 */
export function pathHasComposerShell(pathnameOnly: string): boolean {
  const p = normalizeAppPathname(pathnameOnly)
  return (
    p === '/kesfet' ||
    p === '/ana' ||
    p === '/profil' ||
    p.startsWith('/n/') ||
    p.startsWith('/nprofile/') ||
    p.startsWith('/p/')
  )
}

export type AuthNavigationState = {
  /** `pathname + search`; harici URL / açık yönlendirme enjekte edilemez. */
  from?: string
  /** Giriş sonrası `useConsumeReplyToLocationState` ile işlenen bekleyen yanıt. */
  pendingReply?: ComposerReplyTarget
}

/** `navigate(..., { state })` / `location.state` — Composer rotalarında tüketilir. */
export type ReplyToNavigationState = {
  replyTo?: ComposerReplyTarget
}

/** Oturum sonrası `from` yolunu güvenli iç path’e indirger (open redirect yok). */
export function getSafeReturnPath(state: unknown): string {
  const from = (state as AuthNavigationState | null)?.from
  if (!from || typeof from !== 'string') return '/ana'
  const t = from.trim()
  if (!t.startsWith('/') || t.startsWith('//')) return '/ana'
  if (t.includes('://')) return '/ana'
  return t
}

export type PostAuthNavigateTarget = {
  to: string
  state?: { replyTo: ComposerReplyTarget }
}

/** Oturum açıkken `<Navigate to={…} state={…} />` ile kullanılacak hedef. */
export function getPostAuthNavigateTarget(
  state: unknown,
): PostAuthNavigateTarget {
  const s = state as AuthNavigationState | null | undefined
  const pending = s?.pendingReply
  if (isComposerReplyTarget(pending)) {
    const back = getSafeReturnPath(s)
    const pathOnly = internalPathnameOnly(back)
    if (pathHasComposerShell(pathOnly)) {
      return { to: back, state: { replyTo: pending } }
    }
    return { to: '/ana', state: { replyTo: pending } }
  }
  return { to: getSafeReturnPath(s) }
}
