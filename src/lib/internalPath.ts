/**
 * Auth `from`, RequireSession dönüşü ve `replyTo` tüketiminde ortak biçim:
 * `pathname + search` (harici origin yok; güvenlik `getSafeReturnPath` ile).
 */
export function internalPathFromLocation(loc: {
  pathname: string
  search: string
}): string {
  return `${loc.pathname}${loc.search}`
}

/**
 * Router pathname / iç `from` path’i: trim, tek baştaki `/`, kök dışındaki sondaki `/` kaldırılır.
 */
export function normalizeAppPathname(pathname: string): string {
  let p = pathname.trim()
  if (!p) return '/ana'
  if (!p.startsWith('/')) p = `/${p}`
  p = p.replace(/^\/+/, '/')
  if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1)
  return p
}

/** `/ana?x=1` → `/ana` (normalize); boşsa `/ana`. */
export function internalPathnameOnly(pathWithOptionalQuery: string): string {
  const q = pathWithOptionalQuery.indexOf('?')
  const raw = (q >= 0 ? pathWithOptionalQuery.slice(0, q) : pathWithOptionalQuery).trim()
  if (!raw) return '/ana'
  return normalizeAppPathname(raw)
}
