import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { internalPathFromLocation } from '../lib/internalPath'
import { trackGa4PageView } from '../lib/initFirebase'

/** Üretimde Firebase Analytics ile SPA rota değişimlerini raporlar. */
export function GaRouteMetrics() {
  const location = useLocation()
  const skipFirst = useRef(true)

  useEffect(() => {
    const path = internalPathFromLocation(location)
    if (skipFirst.current) {
      skipFirst.current = false
      return
    }
    trackGa4PageView(path)
  }, [location])

  return null
}
