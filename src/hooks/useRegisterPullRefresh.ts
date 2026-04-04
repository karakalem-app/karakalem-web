import { useContext, useEffect } from 'react'
import { PullRefreshContext } from '../context/pullRefreshContext'

export function useRegisterPullRefresh(onRefresh: () => void) {
  const ctx = useContext(PullRefreshContext)
  useEffect(() => {
    if (!ctx) return
    ctx.registerHandler(onRefresh)
    return () => ctx.registerHandler(null)
  }, [ctx, onRefresh])
}
