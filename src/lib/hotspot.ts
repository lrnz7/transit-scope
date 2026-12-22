import { hexGrid } from '@turf/hex-grid'
import { booleanPointInPolygon } from '@turf/boolean-point-in-polygon'
import type { BBox, Position } from 'geojson'
import type { Network } from './network.ts'
import { analyze } from './scoring.ts'

export type RailData = Pick<Network, 'stations' | 'modes'>

export function buildGrid({ stations, modes }: RailData, bounds: BBox = [106.2, -6.75, 107.25, -6]) {
  return hexGrid(bounds, 0.6, { units: 'kilometers' }).features.map(({ geometry }) => {
    const [east, ne, , west, sw] = geometry.coordinates[0]
    const center: Position = [(east[0] + west[0]) / 2, east[1]]
    const { score, nearest: [nearest] } = analyze(center, stations, modes)
    const bbox: BBox = [west[0], sw[1], east[0], ne[1]]
    return { geometry, bbox, score, name: nearest.station.properties.name, meters: nearest.meters }
  })
}

export type Grid = ReturnType<typeof buildGrid>

export function cellAt(cells: Iterable<Grid[number]>, point: Position) {
  const [lng, lat] = point
  for (const cell of cells) {
    const [w, s, e, n] = cell.bbox
    if (lng < w || lng > e || lat < s || lat > n) continue
    if (booleanPointInPolygon(point, cell.geometry)) return cell
  }
}

export function opacity(score: number) {
  const t = score / 100
  return 0.07 + 0.54 * t * t * (3 - 2 * t)
}
