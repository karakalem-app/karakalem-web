import NDK, {
  NDKPrivateKeySigner,
  type NDKSubscriptionOptions,
} from '@nostr-dev-kit/ndk'
import { readPersistedSessionNsec } from '../lib/persistedSessionNsec'
import { useRelaysStore } from '../stores/relaysStore'

const CLIENT_NAME = 'karakalem'

/**
 * `ndk.connect()` süre verilmezse havuzdaki tüm relay’ler bağlanana kadar bekler;
 * biri takılırsa uygulama sonsuza kadar kilitlenir. NDK bu süre dolunca yine de
 * arka planda bağlanmaya devam eder.
 */
export const NDK_CONNECT_TIMEOUT_MS = 12_000

/** `fetchEvents` / `fetchProfile` gibi EOSE bekleyen çağrılar için üst sınır. */
export const NDK_FETCH_TIMEOUT_MS = 22_000

/** Keşfet global indeks sorgusu — çok uzun asılı kalmayı önler. */
export const NDK_DISCOVER_GLOBAL_FETCH_MS = 32_000

/** `publish()` bazen seçili relay’lere düşmeden asılı kalabiliyor. */
export const NDK_PUBLISH_TIMEOUT_MS = 28_000

let ndkSingleton: NDK | null = null
let connectPromise: Promise<void> | null = null

export function raceWithTimeout<T>(
  promise: Promise<T>,
  ms: number,
  timeoutMessage: string,
): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => {
      window.setTimeout(() => reject(new Error(timeoutMessage)), ms)
    }),
  ])
}

function currentExplicitRelayUrls(): string[] {
  return useRelaysStore.getState().getEffectiveRelayUrls()
}

/**
 * Abonelikleri yalnızca kullanıcı relay listesine bağlar (profil / tek olay tarama).
 */
export function explicitRelaySubscriptionOpts(): Pick<
  NDKSubscriptionOptions,
  'relayUrls'
> {
  return { relayUrls: [...currentExplicitRelayUrls()] }
}

/**
 * Tekil NDK örneği — relay listesi ayarlardan + varsayılanlar ile oluşur.
 */
export function getNdk(): NDK {
  if (!ndkSingleton) {
    ndkSingleton = new NDK({
      explicitRelayUrls: currentExplicitRelayUrls(),
      clientName: CLIENT_NAME,
      /**
       * Outbox açıkken NDK, yazar başına onlarca “geçici relay”e bağlanır (konsol WebSocket
       * gürültüsü + keşfet/profil yavaşlar). İçerik zaten explicit havuzdan geliyor.
       */
      enableOutboxModel: false,
    })
  }
  return ndkSingleton
}

/**
 * Eski NDK’da `signer` yoksa (veya sıfırlama yarışı) diskteki nsec ile imzacıyı geri yükler.
 */
export function attachNdkSignerFromStoredNsec(ndk: NDK): boolean {
  if (ndk.signer) return true
  const nsec = readPersistedSessionNsec()
  if (!nsec) return false
  try {
    ndk.signer = new NDKPrivateKeySigner(nsec, ndk)
    return true
  } catch {
    return false
  }
}

/**
 * Relay listesi değişince NDK’yı sıfırlar, imzacıyı geri yükler, yeniden bağlanır.
 */
export async function resetNdkAfterRelayChange(): Promise<void> {
  const prev = ndkSingleton
  const signer = prev?.signer
  ndkSingleton = null
  connectPromise = null
  const ndk = getNdk()
  ndk.signer = signer
  if (!ndk.signer) {
    attachNdkSignerFromStoredNsec(ndk)
  }
  try {
    await ensureNdkConnected()
  } catch {
    connectPromise = null
  }
}

/**
 * Relay WebSocket bağlantılarını başlatır.
 */
export function ensureNdkConnected(): Promise<void> {
  if (!connectPromise) {
    const ndk = getNdk()
    connectPromise = ndk
      .connect(NDK_CONNECT_TIMEOUT_MS)
      .then(() => undefined)
      .catch((err: unknown) => {
        connectPromise = null
        throw err
      })
  }
  return connectPromise
}

export function applySigner(signer: NDKPrivateKeySigner | undefined): void {
  getNdk().signer = signer
}
