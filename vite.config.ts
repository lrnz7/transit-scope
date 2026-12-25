import { existsSync } from 'node:fs'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig(({ mode }) => ({
  base: '/',
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: { groups: [{ name: 'leaflet', test: /node_modules[\\/]leaflet[\\/]/ }] },
      },
    },
  },
  define: {
    'import.meta.env.ROAD_FILES': JSON.stringify(
      ['toll-gates', 'arterial-roads'].filter((name) => existsSync(`public/data/${name}.geojson`)),
    ),
    'import.meta.env.BUS_CATEGORIES': JSON.stringify(
      ['brt', 'transjabo', 'nonbrt'].filter((key) =>
        ['routes', 'stops'].every((name) => existsSync(`public/data/bus-${key}-${name}.geojson`)),
      ),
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
        name: 'Jangkau — Peta Akses Jabodetabek',
        short_name: 'Jangkau',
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
        globIgnores: ['**/bus-*.geojson', '**/toll-gates.geojson', '**/arterial-roads.geojson',
          '**/walk-isochrones.geojson', '**/tj-stops.geojson'],
        runtimeCaching: [
          {
            urlPattern: /\/data\/walk-isochrones\.geojson$/,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'transitscope-walking-v2', cacheableResponse: { statuses: [200] } },
          },
          {
            urlPattern: /\/data\/(toll-gates|arterial-roads)\.geojson$/,
            handler: 'NetworkFirst',
            options: { cacheName: 'transitscope-roads', cacheableResponse: { statuses: [200] } },
          },
          {
            urlPattern: /\/data\/tj-stops\.geojson$/,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'transitscope-bus',
              networkTimeoutSeconds: 4,
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: /\/data\/bus-(brt|transjabo|nonbrt)-(routes|stops)\.geojson$/,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'transitscope-bus',
              cacheableResponse: { statuses: [200] },
            },
          },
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
