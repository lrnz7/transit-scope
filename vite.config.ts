import { existsSync } from 'node:fs'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig(({ mode }) => ({
  base: '/',
  define: {
    'import.meta.env.HAS_BUS_DATA': JSON.stringify(
      ['routes', 'stops'].every((name) => existsSync(`public/data/bus-${name}.geojson`)),
    ),
    'import.meta.env.VITE_CARTO_API_KEY': JSON.stringify(
      loadEnv(mode, process.cwd(), 'VITE_CARTO_API_KEY').VITE_CARTO_API_KEY?.trim() ?? '',
    ),
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'TransitScope Jabodetabek',
        short_name: 'TransitScope',
        lang: 'id',
        start_url: '/',
        theme_color: '#ffffff',
        background_color: '#f1f3f5',
        display: 'standalone',
        icons: [192, 512].map((size) => ({
          src: '/icon-' + size + '.png',
          sizes: size + 'x' + size,
          type: 'image/png',
        })),
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,woff2,png,geojson}'],
        runtimeCaching: [
          {
            urlPattern:
              /^https:\/\/(?:basemaps\.cartocdn\.com\/rastertiles\/light_all\/\d+\/\d+\/\d+\.png\?key=[^&]+|tile\.openstreetmap\.org\/\d+\/\d+\/\d+\.png)$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'transitscope-tiles',
              cacheableResponse: { statuses: [200] },
              expiration: { maxEntries: 600, maxAgeSeconds: 14 * 24 * 60 * 60 },
            },
          },
        ],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
}))
