import { NDKPrivateKeySigner } from '@nostr-dev-kit/ndk'
import { useMemo } from 'react'
import { normalizePubkeyHex } from './pubkeyNormalize'
import { getNdk } from '../services/ndkService'
import { useSessionStore } from '../stores/sessionStore'

function deriveViewerPubkeyHex(
  pubkeyHex: string | null,
  nsec: string | null,
): string | null {
  const ph = normalizePubkeyHex(pubkeyHex)
  if (ph) return ph
  const t = nsec?.trim()
  if (!t) return null
  try {
    return new NDKPrivateKeySigner(t, getNdk()).pubkey.toLowerCase()
  } catch {
    return null
  }
}

/** Zustand rehydrate ile `pubkeyHex` gecikmeli gelince bile nsec’ten türetir. */
export function getViewerPubkeyHexFromSession(): string | null {
  const st = useSessionStore.getState()
  return deriveViewerPubkeyHex(st.pubkeyHex, st.nsec)
}

export function useViewerPubkeyHex(): string | null {
  const pubkeyHex = useSessionStore((s) => s.pubkeyHex)
  const nsec = useSessionStore((s) => s.nsec)
  return useMemo(
    () => deriveViewerPubkeyHex(pubkeyHex, nsec),
    [pubkeyHex, nsec],
  )
}
