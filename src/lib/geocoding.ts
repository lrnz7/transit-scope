import { COVERAGE_BOUNDS, inBounds } from './coverage.ts'
import type { Position } from 'geojson'

export const MAP_BOUNDS: [[number, number], [number, number]] = [
  [-12, 93],
  [8, 120],
]
export type Address = { name: string; point: Position }

const endpoint = import.meta.env?.VITE_NOMINATIM_URL || 'https://nominatim.openstreetmap.org/search'
const { west, north, east, south } = COVERAGE_BOUNDS
const preferred = [west, north, east, south]
const cache = new Map<string, Address[]>()
let nextRequest = 0

function priority([x, y]: Position) {
  if (inBounds([x, y])) return 0
  return x >= 105 && x <= 114.7 && y >= -8.9 && y <= -5.8 ? 1 : 2
}

export function parseAddresses(data: unknown): Address[] {
  if (!Array.isArray(data)) throw new Error('Respons Nominatim tidak valid')
  const [[south, west], [north, east]] = MAP_BOUNDS
  const results: Address[] = []
  for (const row of data) {
    if (
      typeof row?.display_name !== 'string' ||
      !row.display_name.trim() ||
      typeof row.lon !== 'string' ||
      !row.lon.trim() ||
      typeof row.lat !== 'string' ||
      !row.lat.trim()
    )
      continue
    const x = Number(row.lon),
      y = Number(row.lat)
    if (x >= west && x <= east && y >= south && y <= north)
      results.push({ name: row.display_name, point: [x, y] })
  }
  return results.sort((a, b) => priority(a.point) - priority(b.point))
}

// Public Nominatim accepts submitted searches only, at most one request per second.
export async function searchAddress(query: string, signal: AbortSignal) {
  const key = query.trim().toLowerCase()
  const cached = cache.get(key)
  if (cached) return cached
  await new Promise((resolve) => setTimeout(resolve, 450))
  while (Date.now() < nextRequest) {
    signal.throwIfAborted()
    await new Promise((resolve) => setTimeout(resolve, nextRequest - Date.now()))
  }
  signal.throwIfAborted()
  nextRequest = Date.now() + 1050
  const url = new URL(endpoint)
  url.search = new URLSearchParams({
    q: query.trim(),
    format: 'jsonv2',
    countrycodes: 'id',
    viewbox: preferred.join(','),
    bounded: '0',
    limit: '6',
    'accept-language': 'id',
  }).toString()
  const response = await fetch(url, { signal, credentials: 'omit' })
  if (!response.ok) throw new Error('Nominatim HTTP ' + response.status)
  const results = parseAddresses(await response.json())
  if (cache.size >= 50) cache.delete(cache.keys().next().value!)
  cache.set(key, results)
  return results
}
