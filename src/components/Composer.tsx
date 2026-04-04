import { NDKEvent, NDKPrivateKeySigner } from '@nostr-dev-kit/ndk'
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react'
import {
  isComposerReplyTarget,
  type ComposerReplyTarget,
} from '../lib/composerReply'
import { shortPubkey } from '../lib/feedUtils'
import {
  normalizeEventIdHex,
  normalizePubkeyHex,
} from '../lib/pubkeyNormalize'
import {
  parentNoteSnippetFromContent,
  readParentSnippetCache,
  writeParentSnippetCacheMissing,
  writeParentSnippetCacheOk,
} from '../lib/parentNoteSnippetCache'
import {
  attachNdkSignerFromStoredNsec,
  ensureNdkConnected,
  explicitRelaySubscriptionOpts,
  getNdk,
  NDK_FETCH_TIMEOUT_MS,
  NDK_PUBLISH_TIMEOUT_MS,
  raceWithTimeout,
} from '../services/ndkService'
import { useSessionStore } from '../stores/sessionStore'

const COMPOSER_DRAFT_KEY = 'karakalem-composer-draft'

/** Gömülü önizleme yoksa relay / önbellekten gelen üst metin UI durumu. */
type ReplyPreviewFetchState =
  | { kind: 'none' }
  | { kind: 'loading' }
  | { kind: 'fetched'; text: string }
  | { kind: 'missing' }

type ComposerProps = {
  onPosted?: () => void
  /** NIP-10 yanıt hedefi; üst not relay’den çekilip `reply()` ile etiketlenir. */
  replyTarget?: ComposerReplyTarget | null
  onClearReply?: () => void
}

/** Kind 1 metin notu yayınlar (oturum imzacısı gerekli). */
export function Composer({
  onPosted,
  replyTarget,
  onClearReply,
}: ComposerProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [replyPreviewFetch, setReplyPreviewFetch] =
    useState<ReplyPreviewFetchState>({ kind: 'none' })

  useEffect(() => {
    if (!replyTarget) return
    const id = requestAnimationFrame(() => {
      rootRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      })
    })
    return () => cancelAnimationFrame(id)
  }, [replyTarget])

  useEffect(() => {
    if (!replyTarget || !onClearReply) return
    const onEsc = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      onClearReply()
    }
    document.addEventListener('keydown', onEsc)
    return () => document.removeEventListener('keydown', onEsc)
  }, [replyTarget, onClearReply])

  useEffect(() => {
    if (replyTarget) return
    try {
      const s = sessionStorage.getItem(COMPOSER_DRAFT_KEY)
      if (s) setText(s)
    } catch {
      /* private mode vb. */
    }
  }, [replyTarget])

  useEffect(() => {
    if (!replyTarget?.id) return
    setText('')
  }, [replyTarget?.id])

  useEffect(() => {
    if (!replyTarget) {
      setReplyPreviewFetch({ kind: 'none' })
      return
    }
    const embedded = replyTarget.preview?.trim()
    if (embedded) {
      setReplyPreviewFetch({ kind: 'none' })
      return
    }
    const pid = normalizeEventIdHex(replyTarget.id)
    if (!pid) {
      setReplyPreviewFetch({ kind: 'missing' })
      return
    }
    const cached = readParentSnippetCache(pid)
    if (cached !== 'miss') {
      if (cached.kind === 'ok') {
        setReplyPreviewFetch({ kind: 'fetched', text: cached.snippet })
      } else {
        setReplyPreviewFetch({ kind: 'missing' })
      }
      return
    }

    let cancelled = false
    setReplyPreviewFetch({ kind: 'loading' })
    void (async () => {
      try {
        await ensureNdkConnected()
        const ev = await raceWithTimeout(
          getNdk().fetchEvent(pid, {
            closeOnEose: true,
            ...explicitRelaySubscriptionOpts(),
          }),
          NDK_FETCH_TIMEOUT_MS,
          'Önizleme zaman aşımı.',
        ).catch(() => undefined)
        if (cancelled) return
        if (!ev || ev.kind !== 1) {
          writeParentSnippetCacheMissing(pid)
          setReplyPreviewFetch({ kind: 'missing' })
          return
        }
        const snip = parentNoteSnippetFromContent(ev.content ?? '')
        writeParentSnippetCacheOk(pid, snip)
        setReplyPreviewFetch({ kind: 'fetched', text: snip })
      } catch {
        if (!cancelled) {
          writeParentSnippetCacheMissing(pid)
          setReplyPreviewFetch({ kind: 'missing' })
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [replyTarget])

  useEffect(() => {
    if (replyTarget) return
    const id = window.setTimeout(() => {
      try {
        if (text.trim()) {
          sessionStorage.setItem(COMPOSER_DRAFT_KEY, text)
        } else {
          sessionStorage.removeItem(COMPOSER_DRAFT_KEY)
        }
      } catch {
        /* ignore */
      }
    }, 400)
    return () => clearTimeout(id)
  }, [text, replyTarget])

  const submit = async () => {
    const t = text.trim()
    if (!t || sending) return
    setSending(true)
    setError(null)
    try {
      const ndk = getNdk()
      await ensureNdkConnected()
      if (!ndk.signer) {
        const mem = useSessionStore.getState().nsec?.trim()
        if (mem) {
          try {
            const sessionSigner = new NDKPrivateKeySigner(mem, ndk)
            ndk.signer = sessionSigner
            const st = useSessionStore.getState()
            if (!st.npub || !st.pubkeyHex) {
              useSessionStore.setState({
                npub: sessionSigner.npub,
                pubkeyHex:
                  normalizePubkeyHex(sessionSigner.pubkey) ??
                  sessionSigner.pubkey.toLowerCase(),
              })
            }
          } catch {
            /* devam: disk denemesi */
          }
        }
        if (!ndk.signer) {
          attachNdkSignerFromStoredNsec(ndk)
        }
      }
      if (!ndk.signer) {
        setError(
          'İmzacı bağlı değil. Çıkış yapıp tekrar giriş yap veya sayfayı yenile.',
        )
        return
      }
      if (replyTarget) {
        if (!isComposerReplyTarget(replyTarget)) {
          setError('Geçersiz yanıt hedefi.')
          onClearReply?.()
          return
        }
        const parentId = normalizeEventIdHex(replyTarget.id)
        if (!parentId) {
          setError('Geçersiz yanıt hedefi.')
          onClearReply?.()
          return
        }
        const parent = await raceWithTimeout(
          ndk.fetchEvent(parentId, {
            closeOnEose: true,
            ...explicitRelaySubscriptionOpts(),
          }),
          NDK_FETCH_TIMEOUT_MS,
          'Üst not zaman aşımı.',
        ).catch(() => undefined)
        if (!parent) {
          setError('Yanıtlanacak not bulunamadı veya relay yanıt vermedi.')
          return
        }
        writeParentSnippetCacheOk(
          parentId,
          parentNoteSnippetFromContent(parent.content ?? ''),
        )
        const draft = parent.reply()
        draft.content = t
        await raceWithTimeout(
          draft.publish(),
          NDK_PUBLISH_TIMEOUT_MS,
          'Yayın zaman aşımı.',
        )
        onClearReply?.()
      } else {
        const ev = new NDKEvent(ndk, { kind: 1, content: t })
        await raceWithTimeout(
          ev.publish(),
          NDK_PUBLISH_TIMEOUT_MS,
          'Yayın zaman aşımı.',
        )
      }
      try {
        sessionStorage.removeItem(COMPOSER_DRAFT_KEY)
      } catch {
        /* ignore */
      }
      setText('')
      onPosted?.()
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'Gönderilemedi. Relay veya imza hatası.',
      )
    } finally {
      setSending(false)
    }
  }

  const onTextKeyDown = (e: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Enter' || !(e.metaKey || e.ctrlKey)) return
    e.preventDefault()
    void submit()
  }

  const embeddedQuote = replyTarget?.preview?.trim() ?? ''
  const parentAuthorLabel =
    replyTarget?.authorName?.trim() || shortPubkey(replyTarget?.pubkey ?? '')

  return (
    <div
      ref={rootRef}
      className="scroll-mt-[calc(env(safe-area-inset-top)+4rem)] border-b border-gray-200 px-4 py-3"
    >
      {replyTarget ? (
        <div className="mb-2 space-y-1.5 border border-gray-200 bg-gray-50 px-2.5 py-2 text-xs text-gray-700">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium text-black">Yanıt veriliyor</span>
            <button
              type="button"
              onClick={() => onClearReply?.()}
              className="shrink-0 text-[10px] font-medium uppercase tracking-wide text-gray-500 hover:text-black"
              aria-label="Yanıt modundan çık"
            >
              İptal
            </button>
          </div>
          <p className="text-[11px] text-gray-600">
            <span className="text-gray-500">Kim: </span>
            {parentAuthorLabel}
          </p>
          {embeddedQuote ? (
            <blockquote className="max-h-28 overflow-y-auto border-l-2 border-gray-300 pl-2 text-[11px] leading-snug whitespace-pre-wrap break-words text-gray-800">
              {embeddedQuote}
            </blockquote>
          ) : replyPreviewFetch.kind === 'fetched' ? (
            <blockquote className="max-h-28 overflow-y-auto border-l-2 border-gray-300 pl-2 text-[11px] leading-snug whitespace-pre-wrap break-words text-gray-800">
              {replyPreviewFetch.text === '' ? (
                <span className="text-gray-400">(boş)</span>
              ) : (
                replyPreviewFetch.text
              )}
            </blockquote>
          ) : replyPreviewFetch.kind === 'missing' ? (
            <p className="text-[10px] text-gray-400">
              Üst metin bu relay’lerde bulunamadı; yine de göndermeyi
              deneyebilirsin.
            </p>
          ) : (
            <p className="text-[10px] text-gray-400">Üst not yükleniyor…</p>
          )}
          <p className="text-[10px] text-gray-400">Esc — yanıt modundan çık</p>
        </div>
      ) : null}
      <label htmlFor="composer-text" className="sr-only">
        {replyTarget ? 'Yanıt yaz' : 'Yeni gönderi'}
      </label>
      <textarea
        id="composer-text"
        name="note_content"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onTextKeyDown}
        rows={3}
        disabled={sending}
        autoComplete="off"
        placeholder={
          replyTarget ? 'Yanıtını yaz…' : 'Ne düşünüyorsun?'
        }
        className="w-full resize-none border border-gray-200 bg-white px-3 py-2 text-[15px] leading-relaxed text-black placeholder:text-gray-400 focus:border-black disabled:opacity-60"
      />
      <p className="mt-1.5 text-[10px] text-gray-400">
        ⌘ veya Ctrl + Enter — gönder
      </p>
      <div className="mt-2 flex items-end justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          {error ? (
            <p className="text-xs text-gray-600" role="alert">
              {error}
            </p>
          ) : null}
          <span className="text-xs text-gray-400">
            {text.length} karakter
          </span>
        </div>
        <button
          type="button"
          onClick={() => void submit()}
          disabled={sending || !text.trim()}
          title="⌘ veya Ctrl + Enter"
          className="border border-black bg-black px-4 py-2 text-xs font-medium uppercase tracking-wide text-white disabled:opacity-40"
        >
          {sending ? 'Gönderiliyor…' : 'Gönder'}
        </button>
      </div>
    </div>
  )
}
