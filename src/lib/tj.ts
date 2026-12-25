import type { TjIndex } from '../tj-scoring.js'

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
