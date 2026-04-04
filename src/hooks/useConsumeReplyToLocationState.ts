import { useEffect, type Dispatch, type SetStateAction } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  pathHasComposerShell,
  type ReplyToNavigationState,
} from '../lib/authRedirect'
import {
  isComposerReplyTarget,
  type ComposerReplyTarget,
} from '../lib/composerReply'
import { internalPathFromLocation } from '../lib/internalPath'

/**
 * `navigate(..., { state: { replyTo } })` ile gelen yanıt hedefini yerel state’e alır
 * ve `replace` ile router state’i temizler (aynı URL’de çift işleme / geri yığını kirlenmesi olmasın).
 * Giriş sonrası `replyTo` üretimi: `getPostAuthNavigateTarget` (`authRedirect.ts`).
 * `pathname` `pathHasComposerShell` dışındaysa `replyTo` yutulur (state temizlenir) — yanlış sayfada hedef set edilmez.
 */
export function useConsumeReplyToLocationState(
  setReplyTarget: Dispatch<SetStateAction<ComposerReplyTarget | null>>,
): void {
  const location = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    const st = location.state as ReplyToNavigationState | null
    const replyTo = st?.replyTo
    if (!isComposerReplyTarget(replyTo)) return
    const path = internalPathFromLocation(location)
    if (!pathHasComposerShell(location.pathname)) {
      queueMicrotask(() => {
        navigate(path, { replace: true, state: {} })
      })
      return
    }
    const target = replyTo
    queueMicrotask(() => {
      setReplyTarget(target)
      navigate(path, { replace: true, state: {} })
    })
  }, [location, navigate, setReplyTarget])
}
