import { createContext } from 'react'

export type PullRefreshContextValue = {
  registerHandler: (fn: (() => void) | null) => void
}

export const PullRefreshContext = createContext<PullRefreshContextValue | null>(
  null,
)
