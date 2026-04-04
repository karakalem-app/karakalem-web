import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'karakalemlogo.jpg', 'kalemicon.png'],
      manifest: {
        name: 'karakalem',
        short_name: 'karakalem',
        description:
          'İstemci-taraflı, Nostr tabanlı mikroblog. Sunucu yok, kayıt yok.',
        theme_color: '#000000',
        background_color: '#ffffff',
        display: 'standalone',
        orientation: 'portrait',
        scope: '/',
        start_url: '/',
        lang: 'tr',
        shortcuts: [
          {
            name: 'Ana sayfa',
            short_name: 'Ana',
            description: 'Takip ettiklerinin gönderileri',
            url: '/ana',
            icons: [
              { src: 'kalemicon.png', sizes: '512x512', type: 'image/png' },
            ],
          },
          {
            name: 'Keşfet',
            short_name: 'Keşfet',
            description: 'Genel akış',
            url: '/kesfet',
            icons: [
              { src: 'kalemicon.png', sizes: '512x512', type: 'image/png' },
            ],
          },
          {
            name: 'Profil',
            short_name: 'Profil',
            description: 'Kendi profilin ve gönderilerin',
            url: '/profil',
            icons: [
              { src: 'kalemicon.png', sizes: '512x512', type: 'image/png' },
            ],
          },
        ],
        icons: [
          {
            src: 'kalemicon.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'kalemicon.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: [
          '**/*.{js,css,html,ico,svg,woff2,jpg,jpeg,png,webp,xml,txt}',
        ],
        /** SEO / statik kök dosyalar — yoksa SW tüm navigasyonu index.html’e çeker */
        navigateFallbackDenylist: [
          /^\/sitemap\.xml$/,
          /^\/robots\.txt$/,
          /^\/google[a-z0-9]+\.html$/i,
          /^\/manifest\.webmanifest$/,
        ],
      },
    }),
  ],
})
