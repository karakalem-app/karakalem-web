/**
 * Varsayılan relay havuzu. Kullanıcı Ayarlar’da tek tek devre dışı bırakabilir;
 * ek adresler `relaysStore.extraRelayUrls` ile birleştirilir.
 */
export const DEFAULT_RELAY_URLS: readonly string[] = [
  'wss://nos.lol',
  'wss://relay.primal.net',
  'wss://search.nos.today',
  'wss://offchain.pub',
  'wss://relay.snort.social',
  'wss://relay.nostr.band',
] as const

/**
 * Çoğu ağda sık WebSocket hatası verir; ilk kurulumda kapalı (devre dışı listesinde).
 * Ayarlarda işaretlenerek açılır — listeden silinmez.
 */
export const DEFAULT_RELAYS_OFF_BY_DEFAULT: readonly string[] = [
  'wss://relay.snort.social',
  'wss://relay.nostr.band',
] as const

/**
 * Havuza hiç eklenmez: ne varsayılan ne “ek relay”, ne de NIP-19 ipucu (ipuçları
 * `extraRelayUrls`’e yazılsa bile `getEffectiveRelayUrls` yok sayar).
 */
export const RELAYS_EXCLUDED_FROM_POOL: readonly string[] = [
  'wss://relay.nostr.bg',
] as const
