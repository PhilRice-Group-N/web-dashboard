import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  return {
    // Dev: forward API calls to the local api-server so the browser stays same-origin (no CORS setup needed).
    server: { proxy: { '/v1': { target: env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:8000', changeOrigin: true } } },
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['favicon-light.svg', 'favicon-dark.svg'],
        manifest: {
          name: 'GrainVision — Rice Analytics',
          short_name: 'GrainVision',
          description: 'Automated rice quality analysis dashboard',
          theme_color: '#1e3326',
          background_color: '#f4efe3',
          display: 'standalone',
          start_url: '/results',
          icons: [
            { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
            { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          navigateFallback: '/index.html',
          globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
          // three.js (the 3D prototype model, ~530 KB) is only for the Hardware docs page and About: cache it when first
          // used instead of downloading it on every first visit.
          globIgnores: ['**/scene-*.js'],
          runtimeCaching: [
            { urlPattern: /\/assets\/.*\.js$/, handler: 'CacheFirst', options: { cacheName: 'lazy-chunks', expiration: { maxEntries: 20 } } },
            { urlPattern: /\.(?:webp|jpg)$/, handler: 'CacheFirst', options: { cacheName: 'images', expiration: { maxEntries: 40 } } },
          ],
        },
      }),
    ],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    build: {
      rollupOptions: {
        output: {
          // Long-lived vendor chunks: they change rarely, so browsers keep them cached across app updates.
          // Charts and the map are left to Rollup so they stay lazy (only pages that draw them download them).
          manualChunks(id) {
            if (!id.includes('node_modules')) return
            if (/[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return 'react'
            if (id.includes('@tanstack')) return 'tanstack'
            if (/@radix-ui|@floating-ui|react-remove-scroll|aria-hidden|react-style-singleton|use-callback-ref|use-sidecar/.test(id)) return 'radix'
          },
        },
      },
    },
  }
})
