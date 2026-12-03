import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// Relative base so the build works on GitHub Pages, Netlify, or any static host.
export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      // 'prompt': the app shows an Update bar (UpdatePrompt.tsx) instead of waiting for a relaunch.
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'logo.svg', 'icon-180.png'],
      // tabelog.html is its own page; don't let the app shell answer for it.
      workbox: { navigateFallbackDenylist: [/tabelog\.html/] },
      manifest: {
        name: 'Japan Finder',
        short_name: 'Japan Finder',
        description: 'Find restaurants and clothing shops near you in Japan',
        theme_color: '#f5efe4',
        background_color: '#f5efe4',
        display: 'standalone',
        start_url: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
