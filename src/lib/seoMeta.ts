/** Uygulama kısa adı — title ve og:site_name ile uyumlu */
export const APP_SEO_NAME = 'karakalem'

/**
 * Canlı kanonik kök (Firebase: karakalem.web.app).
 * `public/sitemap.xml`, `public/robots.txt`, `index.html` içindeki mutlak URL’lerle aynı tutun.
 * Çalışma anında `getSiteOrigin()` önce `VITE_SITE_URL` kullanır.
 */
export const CANONICAL_SITE_ORIGIN = 'https://karakalem.web.app'

/** Varsayılan meta açıklama (index.html ile uyumlu, CTR odaklı) */
export const DEFAULT_SEO_DESCRIPTION =
  'Siyah-beyaz, sansürsüz, merkeziyetsiz sosyal ağ. Nostr ile takip et, mikroblog yaz, keşfet. Sunucu yok — anahtarın yalnızca sende.'

/** OG / Twitter açıklamaları için güvenli kısaltma */
export function truncateMeta(text: string, max: number): string {
  const t = text.replace(/\s+/g, ' ').trim()
  if (!t) return ''
  return t.length <= max ? t : `${t.slice(0, Math.max(0, max - 1))}…`
}
