import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { buildRouteIndex } from './src/lib/routeSearch.ts'

const busCategories = (['brt', 'transjabo', 'nonbrt'] as const).filter(key =>
  ['routes', 'stops'].every(name => existsSync(`public/data/bus-${key}-${name}.geojson`)))

function features(name: string) {
  return JSON.parse(readFileSync(`public/data/${name}.geojson`, 'utf8')).features
}

export const routeIndex = buildRouteIndex(
  busCategories.map(category => ({ category, lines: features('bus-' + category + '-routes') })),
  new Set(existsSync('public/data/tj-stops.geojson')
    ? features('tj-stops').flatMap(({ properties }: { properties: { boardable_routes: string[] } }) =>
        properties.boardable_routes)
    : []),
)

function digest(file: string) {
  return 'sha256-' + createHash('sha256').update(readFileSync('public/data/' + file)).digest('base64')
}
export const railSnapshot = {
  stations: digest('stations.geojson'),
  walking: digest('walk-isochrones.geojson'),
}
const railVersion = createHash('sha256').update(JSON.stringify(railSnapshot)).digest('hex').slice(0, 16)

const zoneFile = 'public/data/tj-isochrones.geojson'
const integrity = existsSync(zoneFile)
  ? 'sha256-' + createHash('sha256').update(readFileSync(zoneFile)).digest('base64')
  : ''

export const precacheExclusions = [
  '**/admin-boundaries.topojson', '**/AdminLayer-*.js', '**/adminBoundaries-*.js',
  '**/bus-*.geojson', '**/toll-*.geojson', '**/arterial-roads.geojson',
  '**/walk-isochrones.geojson', '**/tj-stops.geojson', '**/tj-isochrones.geojson',
]
export const adminBoundaryRule = {
  urlPattern: /\/data\/admin-boundaries\.topojson$/,
  handler: 'NetworkFirst' as const,
  options: {
    cacheName: 'transitscope-admin',
    networkTimeoutSeconds: 4,
    cacheableResponse: { statuses: [200] },
  },
}
export const tjZoneRule = {
  urlPattern: /\/data\/tj-isochrones\.geojson$/,
  handler: 'NetworkFirst' as const,
  options: {
    cacheName: 'transitscope-tj-isochrones-v1',
    networkTimeoutSeconds: 4,
    cacheableResponse: { statuses: [200] },
    expiration: { maxEntries: 1, maxAgeSeconds: 30 * 24 * 60 * 60 },
  },
}

export default defineConfig(({ mode }) => ({
  base: '/',
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: { groups: [
          { name: 'leaflet', test: /node_modules[\\/]leaflet[\\/]/ },
          { name: 'routes', test: /src[\\/]RouteCard\.tsx$/ },
        ] },
      },
    },
  },
  define: {
    'import.meta.env.RAIL_SNAPSHOT': JSON.stringify(railSnapshot),
    'import.meta.env.TJ_ZONES_INTEGRITY': JSON.stringify(integrity),
    'import.meta.env.ROAD_FILES': JSON.stringify(
      ['toll-gates', 'toll-roads', 'toll-road-links', 'toll-roads-planned', 'arterial-roads'].filter((name) => existsSync(`public/data/${name}.geojson`)),
    ),
    'import.meta.env.BUS_CATEGORIES': JSON.stringify(busCategories),
    'import.meta.env.TJ_ROUTE_INDEX': JSON.stringify(routeIndex),
    'import.meta.env.VITE_CARTO_API_KEY': JSON.stringify(
      loadEnv(mode, process.cwd(), 'VITE_CARTO_API_KEY').VITE_CARTO_API_KEY?.trim() ?? '',
    ),
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeManifestIcons: false,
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
        globPatterns: ['**/*.{js,css,html,woff2,png,geojson,topojson}'],
        globIgnores: precacheExclusions,
        runtimeCaching: [
          tjZoneRule,
          adminBoundaryRule,
          {
            urlPattern: /\/assets\/(?:AdminLayer|adminBoundaries)-[\w-]+\.js$/,
            handler: 'CacheFirst',
            options: {
              cacheName: 'transitscope-admin-code',
              cacheableResponse: { statuses: [200] },
              expiration: { maxEntries: 4 },
            },
          },
          {
            urlPattern: /\/data\/walk-isochrones\.geojson$/,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'transitscope-walking-' + railVersion, cacheableResponse: { statuses: [200] } },
          },
          {
            urlPattern: /\/data\/(toll-gates|toll-roads|toll-roads-planned|toll-road-links|arterial-roads)\.geojson$/,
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
