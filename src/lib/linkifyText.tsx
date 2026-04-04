import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { nip19 } from 'nostr-tools'
import { npubRoutePath } from './npubCodec'

const LINK_CLASS =
  'break-all text-black underline decoration-gray-400 underline-offset-2 hover:decoration-black'

/** http(s) önce; ardından NIP-19 / NIP-27 tarzı npub, nprofile, note, nevent. */
const TOKEN_RE =
  /\bhttps?:\/\/[^\s<>()]+|\b(?:nostr:)?(?:npub1|nprofile1|note1|nevent1)[a-z0-9]+/gi

function nostrInternalPath(rawToken: string): string | null {
  const normalized = rawToken.replace(/^nostr:/i, '').trim()
  if (!normalized) return null
  try {
    const d = nip19.decode(normalized)
    if (d.type === 'npub' && typeof d.data === 'string') {
      if (!/^[0-9a-f]{64}$/i.test(d.data)) return null
      return npubRoutePath(d.data)
    }
    if (d.type === 'nprofile') {
      return `/nprofile/${encodeURIComponent(normalized)}`
    }
    if (d.type === 'note' || d.type === 'nevent') {
      return `/n/${encodeURIComponent(normalized)}`
    }
    return null
  } catch {
    return null
  }
}

/**
 * Düz metindeki http(s) adreslerini dış bağlantıya; geçerli NIP-19 dizesini uygulama rotasına çevirir.
 * `nsec` kasıtlı olarak eşleşmez.
 */
export function linkifyText(text: string): ReactNode {
  const tokenRe = new RegExp(TOKEN_RE.source, 'gi')
  const segments: ReactNode[] = []
  let last = 0
  let key = 0
  let m: RegExpExecArray | null
  while ((m = tokenRe.exec(text)) !== null) {
    if (m.index > last) segments.push(text.slice(last, m.index))
    const piece = m[0]

    if (/^https?:\/\//i.test(piece)) {
      let url = piece
      let trailing = ''
      const punct = url.match(/[.,;:!?)]+$/u)
      if (punct) {
        trailing = punct[0]
        url = url.slice(0, -trailing.length)
      }
      if (url.length > 0) {
        segments.push(
          <a
            key={key++}
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            title="Yeni sekmede açılır"
            className={LINK_CLASS}
          >
            {url}
          </a>,
        )
      }
      if (trailing) segments.push(trailing)
    } else {
      const to = nostrInternalPath(piece)
      if (to) {
        segments.push(
          <Link key={key++} to={to} className={LINK_CLASS}>
            {piece}
          </Link>,
        )
      } else {
        segments.push(piece)
      }
    }
    last = m.index + m[0].length
  }
  if (last < text.length) segments.push(text.slice(last))
  return segments.length > 0 ? segments : text
}
