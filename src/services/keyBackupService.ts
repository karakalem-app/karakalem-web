import { nip19 } from 'nostr-tools'

const EXPORT_FILENAME = 'karakalem-kimlik-yedegi.txt'

const MAX_IMPORT_BYTES = 48 * 1024

function assertValidNsecBech32(trimmed: string): Uint8Array {
  let decoded: ReturnType<typeof nip19.decode>
  try {
    decoded = nip19.decode(trimmed)
  } catch {
    throw new Error(
      'Dosyadaki metin geçerli bir NIP-19 nsec değil. Başında/sonunda fazladan karakter veya bozuk bech32 olabilir.',
    )
  }
  if (decoded.type !== 'nsec') {
    throw new Error(
      'Bu dosya nsec (gizli anahtar) içermiyor. Yalnızca nsec1… ile başlayan yedekler içe aktarılabilir.',
    )
  }
  if (decoded.data.length !== 32) {
    throw new Error(
      'nsec çözüldü ancak anahtar uzunluğu geçersiz. Dosyanın doğru yedek olduğundan emin ol.',
    )
  }
  return decoded.data
}

/**
 * Gizli anahtarı yalnızca düz metin nsec olarak indirir. Profil alanları dosyaya yazılmaz.
 */
export function exportIdentity(nsec: string): void {
  const trimmed = nsec.trim()
  if (!trimmed) {
    throw new Error('Dışa aktarılacak nsec boş.')
  }
  const secretBytes = assertValidNsecBech32(trimmed)
  const canonical = nip19.nsecEncode(secretBytes)

  const blob = new Blob([`${canonical}\n`], {
    type: 'text/plain;charset=utf-8',
  })
  const url = URL.createObjectURL(blob)
  try {
    const a = document.createElement('a')
    a.href = url
    a.download = EXPORT_FILENAME
    a.rel = 'noopener'
    a.style.display = 'none'
    document.body.appendChild(a)
    a.click()
    a.remove()
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 0)
  }
}

/**
 * .txt dosyasından nsec okur; trim + NIP-19 doğrulama. Geçerliyse kanonik nsec1… döner.
 */
export function importIdentity(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error('Dosya seçilmedi.'))
      return
    }
    if (file.size === 0) {
      reject(new Error('Dosya boş.'))
      return
    }
    if (file.size > MAX_IMPORT_BYTES) {
      reject(
        new Error(
          'Dosya çok büyük. Kimlik yedeği yalnızca kısa bir nsec satırı içermeli.',
        ),
      )
      return
    }

    const reader = new FileReader()
    reader.onerror = () => {
      reject(new Error('Dosya okunamadı. Tekrar dene veya başka bir dosya seç.'))
    }
    reader.onload = () => {
      try {
        const raw = String(reader.result ?? '')
        const trimmed = raw.trim()
        if (!trimmed) {
          reject(new Error('Dosyada okunabilir metin yok (yalnızca boşluk olabilir).'))
          return
        }
        const secretBytes = assertValidNsecBech32(trimmed)
        resolve(nip19.nsecEncode(secretBytes))
      } catch (e) {
        if (e instanceof Error) {
          reject(e)
          return
        }
        reject(
          new Error(
            'Dosya işlenemedi. Geçerli bir karakalem-kimlik-yedegi.txt veya nsec1… dosyası kullan.',
          ),
        )
      }
    }
    reader.readAsText(file, 'UTF-8')
  })
}
