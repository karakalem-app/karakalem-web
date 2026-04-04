import { useLayoutEffect, useMemo, useRef } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { SEO } from '../components/SEO'
import { internalPathFromLocation } from '../lib/internalPath'
import { decodeNprofileFromRoute, npubRoutePath } from '../lib/npubCodec'
import { resetNdkAfterRelayChange } from '../services/ndkService'
import { useRelaysStore } from '../stores/relaysStore'

/**
 * `/nprofile/:encoded` — NIP-19 nprofile bağlantılarını `/p/npub…` adresine yönlendirir.
 * Profilde tanımlı relay ipuçları geçerliyse ek relay listesine (ayarlardan kaldırılabilir) eklenir.
 * İpuçları, `<Navigate />` çocuğunun etkisinden önce işlensin diye `useLayoutEffect` + `navigate` kullanılır.
 */
export function PublicNprofilePage() {
  const { encoded } = useParams<{ encoded: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const appliedForEncodedRef = useRef<string | null>(null)

  const decoded = useMemo(
    () => (encoded ? decodeNprofileFromRoute(encoded) : null),
    [encoded],
  )

  useLayoutEffect(() => {
    if (!encoded || !decoded) return

    if (
      appliedForEncodedRef.current !== encoded &&
      decoded.relayHints.length > 0
    ) {
      appliedForEncodedRef.current = encoded
      let anyAdded = false
      for (const r of decoded.relayHints) {
        const res = useRelaysStore.getState().addRelayUrl(r)
        if (res.ok) anyAdded = true
      }
      if (anyAdded) void resetNdkAfterRelayChange()
    }

    navigate(npubRoutePath(decoded.pubkey), {
      replace: true,
      state: location.state,
    })
  }, [encoded, decoded, navigate, location])

  if (!encoded || !decoded) {
    return (
      <div className="px-4 py-16 text-center">
        <SEO
          title="Geçersiz profil bağlantısı"
          description="nprofile (NIP-19) bağlantısı geçersiz veya çözülemedi."
          canonicalPath={
            encoded ? `/nprofile/${encodeURIComponent(encoded)}` : '/kesfet'
          }
        />
        <p className="text-sm text-gray-600" role="status">
          Geçersiz nprofile.
        </p>
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="mt-6 border border-black bg-white px-4 py-2 text-xs font-medium text-black"
        >
          Geri
        </button>
        <p className="mt-6 text-xs text-gray-400">
          <Link to="/kesfet" className="underline decoration-gray-300 underline-offset-2">
            Keşfet
          </Link>
          {' · '}
          <Link
            to="/auth"
            state={{ from: internalPathFromLocation(location) }}
            className="underline decoration-gray-300 underline-offset-2"
          >
            Giriş
          </Link>
        </p>
      </div>
    )
  }

  return null
}
