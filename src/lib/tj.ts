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
    fetch('/data/tj-stops.geojson'),
    import('../tj-scoring.js'),
  ])
  if (!response.ok) throw new Error(`TJ HTTP ${response.status}`)
  const index = indexTjStops(await response.json())
  if (!index.clusters.size) throw new Error('Data halte TJ kosong')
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
