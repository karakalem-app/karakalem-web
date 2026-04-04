import { CANONICAL_SITE_ORIGIN } from '../lib/seoMeta'

/**
 * Üretimde Open Graph / canonical için mutlak URL kökü.
 * `.env.production` içinde `VITE_SITE_URL=https://karakalem.web.app` (sonunda `/` olmasın).
 * Tanımlı değilse tarayıcıda `window.location.origin`, SSR yokken `CANONICAL_SITE_ORIGIN`.
 */
const FALLBACK_ORIGIN = CANONICAL_SITE_ORIGIN

export function getSiteOrigin(): string {
  const env = import.meta.env.VITE_SITE_URL
  if (typeof env === 'string' && env.trim().length > 0) {
    return env.replace(/\/$/, '')
  }
  if (typeof window !== 'undefined') {
    return window.location.origin
  }
  return FALLBACK_ORIGIN
}
