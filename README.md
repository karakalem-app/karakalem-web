<div align="center">

<img src="./public/karakalemlogo.jpg" width="150" alt="Karakalem Logo" />

# Karakalem

**Saf düşünce, sıfır gürültü. Merkeziyetsiz, sunucusuz ve monokrom sosyal ağ.**

Marka, vizyon ve manifesto için organizasyon sayfası: **[github.com/karakalem-app](https://github.com/karakalem-app)**.

[![License: MIT](https://img.shields.io/badge/License-MIT-000000?style=flat-square)](./LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-666666?style=flat-square)](https://github.com/karakalem-app/karakalem-web/pulls)
[![React](https://img.shields.io/badge/React-19-000000?style=flat-square&logo=react&logoColor=white)](https://react.dev/)
[![Nostr](https://img.shields.io/badge/Nostr-protokolü-444444?style=flat-square)](https://nostr.com/)

</div>

---

## Karakalem nedir?

**Karakalem**, klasik anlamda bir “backend” veya merkezi veritabanı barındırmayan, **yalnızca istemci tarafında** çalışan bir **Nostr** arayüzüdür. Gönderileriniz, takip listeniz ve kimlik mantığı **röle ağı** ve **cihazınızdaki yerel depolama** üzerinden işler; tek bir şirketin sunucusunda hesap tablosu yoktur.

Tasarım dili bilinçli biçimde **siyah, beyaz ve gri** üzerine kuruludur: renkli dikkat ekonomisine karşı, **tipografi ve kontrast** öne çıkar. Felsefe özü: **az arayüz, çok düşünce** — merkeziyetsizliği sadece altyapıda değil, deneyimin sakinliğinde de hissettirmek.

> **Not:** Üretimde yapılandırılırsa **Firebase Analytics** (yalnızca istemci SDK) sayfa görüntüleme gibi ölçümler toplayabilir; **Nostr anahtarınız ve not içeriğiniz** yine protokol ve cihazınızın kontrolünde kalır.

---

## Öne çıkan özellikler

| | |
| :-- | :-- |
| 🗝️ **Kayıtsız kimlik** | E-posta veya şirket hesabı yok. **NIP-19 nsec** ile oturum; kimlik yedeği **`.txt`** dosyası olarak dışa / içe aktarılabilir. |
| ⬜ **Çevrimdışı öncelikli kabuk** | **PWA** (`vite-plugin-pwa`): uygulama kurulabilir, **Service Worker** statik varlıkları önbelleğe alır. Oturum ve listeler **Zustand `persist`** ile tarayıcıda saklanır (çoğunlukla `localStorage`). |
| ⬛ **Monokrom deneyim** | Arayüz katmanı siyah-beyaz-gri; odak **metin ve okunabilirlik**te. Harici medya bağlantıları kaynağın kendi görünümünde açılır. |
| ✒️ **Mikroblog ve zincir** | **Kind 1** notlar, **NIP-10** yanıtlar, kalıcı **note1** bağlantıları; **Kind 7 / 6 / 16** ile beğeni ve repost. |
| ⚙️ **Röle-merkezli ağ** | Yapılandırılabilir **röle havuzu**, **NDK** ile abonelik ve yayın; ayarlardan ek röle ve varsayılanları yönetme. |

### Protokol vizyonu (yol haritası)

Nostr ekosisteminde **NIP-44** (şifreli özel mesajlaşma), **NIP-40** (süreli notlar) ve akışta **medya için tutarlı grayscale** gibi katmanlar teknik olarak mümkündür; bu depoda **öncelik mikroblog + profil + PWA** omurgasıdır. İlgili NIP’ler gelecek sürümlerde ayrı tasarım ve güvenlik incelemesiyle değerlendirilir.

---

## Teknoloji yığını

| Alan | Seçim |
| :-- | :-- |
| **Ön yüz** | React **19**, Vite, TypeScript |
| **Ağ ve kriptografi** | `@nostr-dev-kit/ndk`, `nostr-tools` |
| **Durum ve kalıcılık** | Zustand (+ `persist`), tarayıcı `localStorage` |
| **Stil** | Tailwind CSS **4**, sıkı monokrom yüzey kuralları |
| **PWA** | `vite-plugin-pwa` (Workbox) |

---

## Hızlı başlangıç

```bash
git clone https://github.com/karakalem-app/karakalem-web.git
cd karakalem-web
npm install
npm run dev
```

Üretim derlemesi: `npm run build` → çıktı `dist/`. Statik barındırma örneği: `npm run deploy` (Firebase Hosting, yapılandırma gerekir).

---

## Mimari notlar (geliştiriciler)

- **Profil (Kind 0):** Görünen ad, about, avatar ve benzeri alanlar Nostr **Kind 0** olayı olarak yayınlanır; başka kullanıcıların profilleri rölelerden **`fetchProfile`** / abonelik ile okunur.
- **Kimlik yedeği:** `keyBackupService` ve ilgili UI, **metin tabanlı yedek** (npub / nsec satırları) üzerinden içe aktarımı destekler; dosya **yalnızca sizin cihazınızda** işlenir, merkezi bir “hesap kurtarma” sunucusu yoktur.
- **Tek NDK örneği:** `ndkService` içinde paylaşılan bir **NDK** örneği; röle listesi değişince bağlantı yeniden kurulur. Akışlar tarihsel `fetch` + canlı `subscribe` bileşimiyle güncellenir.

Daha ayrıntılı iç akış (rotalar, mağazalar, NIP tablosu) için kaynak kodundaki `src/pages`, `src/stores` ve `src/services` dizinlerine bakın.

---

## Lisans

**MIT License** — ayrıntılar için [LICENSE](./LICENSE) dosyasına bakın.
