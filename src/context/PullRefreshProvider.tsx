import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { PullRefreshContext } from './pullRefreshContext'

const PULL_THRESHOLD_PX = 72
const MAX_PULL_PX = 120

export function PullRefreshProvider({ children }: { children: ReactNode }) {
  const handlerRef = useRef<(() => void) | null>(null)
  const [pullPx, setPullPx] = useState(0)
  const pullPxRef = useRef(0)
  const touchRef = useRef<{
    startY: number
    active: boolean
    armed: boolean
  } | null>(null)

  const registerHandler = useCallback((fn: (() => void) | null) => {
    handlerRef.current = fn
  }, [])

  useEffect(() => {
    const el = document.getElementById('app-main-scroll')
    if (!el) return

    const onTouchStart = (e: TouchEvent) => {
      if (el.scrollTop > 2) return
      touchRef.current = {
        startY: e.touches[0].clientY,
        active: true,
        armed: el.scrollTop <= 0,
      }
    }

    const onTouchMove = (e: TouchEvent) => {
      const t = touchRef.current
      if (!t?.active || !t.armed) return
      if (el.scrollTop > 0) {
        pullPxRef.current = 0
        setPullPx(0)
        return
      }
      const dy = e.touches[0].clientY - t.startY
      if (dy > 0) {
        e.preventDefault()
        const px = Math.min(MAX_PULL_PX, dy * 0.45)
        pullPxRef.current = px
        setPullPx(px)
      } else {
        pullPxRef.current = 0
        setPullPx(0)
      }
    }

    const onTouchEnd = () => {
      touchRef.current = null
      const px = pullPxRef.current
      pullPxRef.current = 0
      setPullPx(0)
      if (px >= PULL_THRESHOLD_PX) {
        handlerRef.current?.()
      }
    }

    const onTouchCancel = () => {
      touchRef.current = null
      pullPxRef.current = 0
      setPullPx(0)
    }

    el.addEventListener('touchstart', onTouchStart, { passive: true })
    el.addEventListener('touchmove', onTouchMove, { passive: false })
    el.addEventListener('touchend', onTouchEnd)
    el.addEventListener('touchcancel', onTouchCancel)

    return () => {
      el.removeEventListener('touchstart', onTouchStart)
      el.removeEventListener('touchmove', onTouchMove)
      el.removeEventListener('touchend', onTouchEnd)
      el.removeEventListener('touchcancel', onTouchCancel)
    }
  }, [])

  return (
    <PullRefreshContext.Provider value={{ registerHandler }}>
      {pullPx > 8 ? (
        <div
          className="pointer-events-none fixed left-0 right-0 top-0 z-[20] flex justify-center pt-[env(safe-area-inset-top)]"
          style={{ opacity: Math.min(1, pullPx / PULL_THRESHOLD_PX) }}
          aria-hidden
        >
          <span className="mt-2 rounded-full border border-gray-300 bg-white px-3 py-1 text-[10px] font-medium uppercase tracking-wide text-gray-600 shadow-sm">
            Bırak — yenile
          </span>
        </div>
      ) : null}
      {children}
    </PullRefreshContext.Provider>
  )
}
