import { AnimatePresence, motion } from 'framer-motion'
import { Compass, Home, UserRound } from 'lucide-react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { RemoteAvatar } from '../components/RemoteAvatar'
import { shortPubkey } from '../lib/feedUtils'
import { useAuthStore } from '../stores/authStore'
import { useSessionStore } from '../stores/sessionStore'

const navItemClass = ({ isActive }: { isActive: boolean }) =>
  [
    'flex min-w-[4.5rem] flex-col items-center gap-1 py-2 text-[10px] font-medium uppercase tracking-wider transition-colors',
    isActive ? 'text-black' : 'text-gray-400 hover:text-gray-600',
  ].join(' ')

/**
 * Mobil öncelikli kabuk: üstte serbest içerik, altta sabit sekme çubuğu.
 * Yalnızca siyah / beyaz / gri tonları.
 */
export function AppLayout() {
  const location = useLocation()
  const pubkeyHex = useSessionStore((s) => s.pubkeyHex)
  const meProfile = useAuthStore((s) =>
    pubkeyHex && s.isProfileCacheForPubkey(pubkeyHex) ? s.userProfile : null,
  )
  const mePic = meProfile?.picture
  const meLabel =
    meProfile?.displayName?.trim() ||
    meProfile?.name?.trim() ||
    (pubkeyHex ? shortPubkey(pubkeyHex) : '')

  return (
    <div className="relative flex min-h-dvh flex-col bg-white text-black">
      <a
        href="#app-main-scroll"
        className="absolute left-4 top-0 z-[200] -translate-y-[200%] border border-black bg-white px-3 py-2 text-xs font-medium text-black shadow-sm transition-transform focus:translate-y-4"
      >
        İçeriğe atla
      </a>
      {pubkeyHex ? (
        <div className="shrink-0 border-b border-gray-200 bg-white">
          <NavLink
            to="/profil"
            className={({ isActive }) =>
              [
                'flex items-center gap-2.5 px-4 py-2.5 transition-colors',
                isActive ? 'bg-gray-50' : 'hover:bg-gray-50/80',
              ].join(' ')
            }
            aria-label={`Profil: ${meLabel}`}
          >
            {mePic ? (
              <RemoteAvatar
                key={mePic}
                pictureUrl={mePic}
                boxClassName="h-9 w-9 shrink-0"
                iconClassName="h-4 w-4 stroke-[1.25]"
              />
            ) : (
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-gray-200 bg-gray-50 text-gray-400"
                aria-hidden
              >
                <UserRound className="h-4 w-4 stroke-[1.25]" />
              </div>
            )}
            <div className="min-w-0 flex-1 text-left">
              <p className="truncate text-xs font-medium text-black">
                {meLabel}
              </p>
              <p className="text-[10px] uppercase tracking-wider text-gray-400">
                Profilim
              </p>
            </div>
          </NavLink>
        </div>
      ) : null}
      <main
        id="app-main-scroll"
        tabIndex={-1}
        aria-label="Ana içerik"
        className="flex-1 overflow-y-auto pb-[calc(4.5rem+env(safe-area-inset-bottom))] focus:outline-none"
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          >
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </main>

      <nav
        className="fixed bottom-0 left-0 right-0 z-10 border-t border-gray-200 bg-white pt-1"
        style={{
          paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))',
        }}
        aria-label="Ana gezinme"
      >
        <div className="mx-auto flex max-w-lg justify-around">
          <NavLink to="/ana" className={navItemClass} end>
            <Home className="h-6 w-6 stroke-[1.25]" aria-hidden />
            Ana
          </NavLink>
          <NavLink to="/kesfet" className={navItemClass}>
            <Compass className="h-6 w-6 stroke-[1.25]" aria-hidden />
            Keşfet
          </NavLink>
          <NavLink to="/profil" className={navItemClass}>
            <UserRound className="h-6 w-6 stroke-[1.25]" aria-hidden />
            Profil
          </NavLink>
        </div>
      </nav>
    </div>
  )
}
