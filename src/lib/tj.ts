import type { TjIndex, TjResult } from '../tj-scoring.js'

export const tjRadiusM = 1200

export function tjConnections({ winner, nearestStops }: Pick<TjResult, 'winner' | 'nearestStops'>) {
  // The weighted winner can be farther away than all three stops in the panel.
  const seen = new Set<string>()
  const links = []
  for (const stop of [winner, ...nearestStops]) {
    if (!stop || seen.has(stop.stop_id)) continue
    seen.add(stop.stop_id)
    links.push({ stop, solid: links.length === 0, outside: !winner || stop.distanceM > tjRadiusM })
    if (links.length === 3) break
  }
  return links
}

async function fetchIndex() {
  const [response, { indexTjStops }] = await Promise.all([
    fetch('/data/tj-stops.geojson', { signal: AbortSignal.timeout?.(10000) }),
    import('../tj-scoring.js'),
  ])
  if (!response.ok) throw new Error(`TJ HTTP ${response.status}`)
  const bytes = await response.arrayBuffer()
  const index = indexTjStops(JSON.parse(new TextDecoder().decode(bytes)))
  if (!index.clusters.size) throw new Error('Data halte TJ kosong')
  index.stopsSha256 = globalThis.crypto?.subtle?.digest('SHA-256', bytes)
    .then(hash => Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join(''))
    .catch(() => undefined)
  return index
}

export function createTjLoader() {
  // Rapid mode switches share the pending request. Only a failure permits a new fetch.
  let pending: Promise<TjIndex> | undefined
  return () => {
    pending ??= fetchIndex().catch(error => {
      pending = undefined
      throw error
    })
    return pending
  }
}
