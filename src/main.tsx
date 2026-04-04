import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import { registerSW } from 'virtual:pwa-register'
import { PullRefreshProvider } from './context/PullRefreshProvider'
import './index.css'
import App from './App.tsx'
import { initFirebaseAnalytics } from './lib/initFirebase'
import { ensureNdkConnected } from './services/ndkService'
import { useRelaysStore } from './stores/relaysStore'

registerSW({ immediate: true })

const rootEl = document.getElementById('root')!

void (async () => {
  await useRelaysStore.persist.rehydrate()
  void ensureNdkConnected().catch(() => {
    /* Relay ağı kapalı / engelli olabilir. */
  })
  void initFirebaseAnalytics()
  createRoot(rootEl).render(
    <StrictMode>
      <BrowserRouter>
        <HelmetProvider>
          <PullRefreshProvider>
            <App />
          </PullRefreshProvider>
        </HelmetProvider>
      </BrowserRouter>
    </StrictMode>,
  )
})()
