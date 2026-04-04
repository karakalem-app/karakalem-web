import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AuthProfileBootstrap } from './components/AuthProfileBootstrap'
import { GaRouteMetrics } from './components/GaRouteMetrics'
import { FollowListBootstrap } from './components/FollowListBootstrap'
import { HydrationSplash } from './components/HydrationSplash'
import { RequireSession } from './components/RequireSession'
import { usePersistHydration } from './hooks/usePersistHydration'
import { AppLayout } from './layouts/AppLayout'
import { internalPathFromLocation } from './lib/internalPath'
import { useSessionStore } from './stores/sessionStore'

const AuthPage = lazy(() =>
  import('./pages/AuthPage').then((m) => ({ default: m.AuthPage })),
)
const HomePage = lazy(() =>
  import('./pages/HomePage').then((m) => ({ default: m.HomePage })),
)
const DiscoverPage = lazy(() =>
  import('./pages/DiscoverPage').then((m) => ({ default: m.DiscoverPage })),
)
const ProfilePage = lazy(() =>
  import('./pages/ProfilePage').then((m) => ({ default: m.ProfilePage })),
)
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })),
)
const PublicProfilePage = lazy(() =>
  import('./pages/PublicProfilePage').then((m) => ({
    default: m.PublicProfilePage,
  })),
)
const PublicNprofilePage = lazy(() =>
  import('./pages/PublicNprofilePage').then((m) => ({
    default: m.PublicNprofilePage,
  })),
)
const NotePermalinkPage = lazy(() =>
  import('./pages/NotePermalinkPage').then((m) => ({
    default: m.NotePermalinkPage,
  })),
)

function RouteFallback() {
  return (
    <div
      className="flex min-h-dvh items-center justify-center bg-white text-xs text-gray-500"
      role="status"
      aria-live="polite"
    >
      Yükleniyor…
    </div>
  )
}

function RootRedirect() {
  const nsec = useSessionStore((s) => s.nsec)
  const location = useLocation()
  if (nsec) return <Navigate to="/ana" replace />
  const from = internalPathFromLocation(location)
  return (
    <Navigate
      to="/auth"
      replace
      state={from !== '/' && from !== '/auth' ? { from } : undefined}
    />
  )
}

export default function App() {
  const hydrated = usePersistHydration()

  if (!hydrated) {
    return <HydrationSplash />
  }

  return (
    <>
      <GaRouteMetrics />
      <FollowListBootstrap />
      <AuthProfileBootstrap />
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/auth" element={<AuthPage />} />
          <Route element={<AppLayout />}>
            <Route path="/kesfet" element={<DiscoverPage />} />
            <Route element={<RequireSession />}>
              <Route path="/ana" element={<HomePage />} />
              <Route path="/profil" element={<ProfilePage />} />
              <Route path="/profil/ayarlar" element={<SettingsPage />} />
            </Route>
            <Route path="/p/:npub" element={<PublicProfilePage />} />
            <Route
              path="/nprofile/:encoded"
              element={<PublicNprofilePage />}
            />
            <Route path="/n/:encoded" element={<NotePermalinkPage />} />
          </Route>
          <Route path="/" element={<RootRedirect />} />
          <Route path="*" element={<RootRedirect />} />
        </Routes>
      </Suspense>
    </>
  )
}
