import { distance } from '@turf/distance'
import type { Position } from 'geojson'
import type { TjIndex } from '../tj-scoring.js'

export function closestPlatform(index: TjIndex, id: string, point: Position) {
  const { stops } = index.clusters.get(id)!
  let closestStop = stops[0]
  let meters = Infinity
  for (const stop of stops) {
    const d = distance(point, [stop.lon, stop.lat], { units: 'meters' })
    if (d < meters) {
      meters = d
      closestStop = stop
    }
  }
  return { closestStop, meters }
}
