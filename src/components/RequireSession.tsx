import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { internalPathFromLocation } from '../lib/internalPath'
import { useSessionStore } from '../stores/sessionStore'

/** Oturum (nsec) yoksa /auth’a yönlendirir. */
export function RequireSession() {
  const nsec = useSessionStore((s) => s.nsec)
  const location = useLocation()

  if (!nsec) {
    const from = internalPathFromLocation(location)
    return <Navigate to="/auth" replace state={{ from }} />
  }

  return <Outlet />
}
