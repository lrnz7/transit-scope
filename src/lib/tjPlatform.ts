import { distance } from '@turf/distance'
import type { Position } from 'geojson'
import type { TjIndex } from '../tj-scoring.js'

export function closestPlatform(index: TjIndex, id: string, point: Position) {
  const stops = index.clusters.get(id)?.stops
  if (!stops?.length) return undefined
  let closestStop: typeof stops[number] | undefined
  let meters = Infinity
  for (const stop of stops) {
    const d = distance(point, [stop.lon, stop.lat], { units: 'meters' })
    if (d < meters) {
      meters = d
      closestStop = stop
    }
  }
  return closestStop && { closestStop, meters, stops }
}
