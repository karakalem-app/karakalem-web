/** Zustand `persist` oturum anahtarı — `sessionStore` ile aynı olmalı. */
const SESSION_STORAGE_KEY = 'karakalem-session'

/**
 * localStorage’daki oturum blobundan nsec okur (NDK imzacısı geri yüklemek için).
 */
export function readPersistedSessionNsec(): string | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as {
      state?: { nsec?: string | null }
    }
    const nsec = parsed.state?.nsec
    if (typeof nsec !== 'string' || !nsec.trim()) return null
    return nsec.trim()
  } catch {
    return null
  }
}
