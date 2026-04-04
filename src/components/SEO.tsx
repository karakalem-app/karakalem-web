import { Helmet } from 'react-helmet-async'
import { useLocation } from 'react-router-dom'
import { getSiteOrigin } from '../config/siteUrl'
import { internalPathFromLocation } from '../lib/internalPath'
import {
  APP_SEO_NAME,
  DEFAULT_SEO_DESCRIPTION,
  truncateMeta,
} from '../lib/seoMeta'

const DEFAULT_OG_PATH = '/karakalemlogo.jpg'

export type SEOProps = {
  /** Sekmede ve OG başlığında "| karakalem" öncesi görünen kısım */
  title: string
  description: string
  /** Tam URL veya site köküne göre yol (örn. /karakalemlogo.jpg). Boşsa marka görseli. */
  ogImage?: string
  /** canonical ve og:url; verilmezse mevcut pathname + search */
  canonicalPath?: string
  ogType?: 'website' | 'article'
  /** Giriş / özel sayfalar için */
  noindex?: boolean
}

function resolveAbsoluteUrl(pathOrUrl: string): string {
  const origin = getSiteOrigin()
  if (pathOrUrl.startsWith('http://') || pathOrUrl.startsWith('https://')) {
    return pathOrUrl
  }
  const path = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`
  return `${origin}${path}`
}

/**
 * Sayfa başlığı, açıklama, canonical, Open Graph ve Twitter Card etiketleri.
 * Statik `index.html` kök paylaşım etiketleri içerir; SPA içinde bu bileşen `VITE_SITE_URL` / `CANONICAL_SITE_ORIGIN` ile sayfa başına canonical ve OG günceller.
 */
export function SEO({
  title,
  description,
  ogImage,
  canonicalPath,
  ogType = 'website',
  noindex = false,
}: SEOProps) {
  const location = useLocation()
  const path = canonicalPath ?? internalPathFromLocation(location)
  const canonical = resolveAbsoluteUrl(path.startsWith('/') ? path : `/${path}`)

  const segment = title.trim() || APP_SEO_NAME
  const fullTitle =
    segment === APP_SEO_NAME ? APP_SEO_NAME : `${segment} | ${APP_SEO_NAME}`

  const safeDescription = truncateMeta(description, 300) || DEFAULT_SEO_DESCRIPTION
  const imageUrl = resolveAbsoluteUrl(ogImage ?? DEFAULT_OG_PATH)

  return (
    <Helmet>
      <html lang="tr" />
      <title>{fullTitle}</title>
      <meta name="description" content={safeDescription} />
      {noindex ? (
        <meta name="robots" content="noindex, nofollow" />
      ) : (
        <meta name="robots" content="index, follow" />
      )}
      <link rel="canonical" href={canonical} />

      <meta property="og:type" content={ogType} />
      <meta property="og:site_name" content={APP_SEO_NAME} />
      <meta property="og:locale" content="tr_TR" />
      <meta property="og:title" content={fullTitle} />
      <meta property="og:description" content={safeDescription} />
      <meta property="og:url" content={canonical} />
      <meta property="og:image" content={imageUrl} />
      <meta property="og:image:alt" content={fullTitle} />

      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={fullTitle} />
      <meta name="twitter:description" content={safeDescription} />
      <meta name="twitter:image" content={imageUrl} />
    </Helmet>
  )
}
