import { distance } from '@turf/distance'
import { landAt } from './land.ts'
import type { Position } from 'geojson'

export const COVERAGE_BOUNDS = { west: 106.2, east: 107.35, south: -6.95, north: -5.85 }
export const outsideMessage = 'Lokasi ini di luar cakupan penilaian Jangkau.'

export function inBounds([lon, lat]: Position) {
  const { west, east, south, north } = COVERAGE_BOUNDS
  return lon >= west && lon <= east && lat >= south && lat <= north
}

// Production points in file order, retaining only those >5 km from all earlier
// anchors. Every 5 km scoring circle therefore fits inside a 10 km anchor circle.
// Keep this independent of which layers are loaded. See tests/coverage.test.mjs.
export const coverageAnchors: Position[] = [
  [106.816119, -6.137467], [106.832889, -6.186933], [106.858419, -6.227533],
  [106.844757, -6.283767], [106.834817, -6.330624], [106.821211, -6.392071],
  [106.923636, -6.215728], [106.980746, -6.225136], [106.78228, -6.237843],
  [106.743565, -6.277592], [106.675047, -6.315506], [106.771586, -6.161189],
  [106.72278, -6.162756], [106.663944, -6.172407], [106.88145, -6.110601],
  [106.792463, -6.292471], [106.891393, -6.183375], [106.884358, -6.309552],
  [106.895652, -6.373896], [106.802348, -6.44882], [106.794996, -6.493233],
  [106.790717, -6.594282], [106.852498, -6.464113], [106.906328, -6.466394],
  [107.055785, -6.258621], [107.111229, -6.257488], [106.618964, -6.329664],
  [106.569848, -6.344322], [106.509654, -6.354249], [106.461666, -6.327304],
  [106.411653, -6.335727], [106.332662, -6.335], [106.251523, -6.352796],
  [106.6510538, -6.1278915], [106.6328877, -6.2200447], [106.7389438, -6.2064482],
  [106.8442603, -6.5654489], [106.9392541, -6.1419842], [107.14266, -6.3123661],
  [106.5623678, -6.2200788], [106.9500699, -6.2582642], [106.8590764, -6.6554451],
  [106.9466396, -6.3878315], [107.1857171, -6.3428939], [107.340143, -6.3526919],
  [106.2871136, -6.140206], [106.7356771, -6.1152567], [106.892895, -6.4217713],
  [106.688271, -6.2673973], [106.4592618, -6.1993454], [106.3380695, -6.1762187],
  [106.7758083, -6.363358], [107.2705837, -6.3432841], [106.8253731, -6.703158],
  [107.0300912, -6.3509075], [106.7997709, -6.7515199], [106.7645279, -6.5267433],
  [106.6963453, -6.0677014], [107.0725466, -6.307968], [106.9901849, -6.1039409],
  [106.7665529, -6.8581067], [106.2518396, -6.2866507], [106.2569496, -6.2188602],
  [107.0669052, -6.190568], [106.97427, -6.17631], [106.68105, -6.214583],
  [106.9841836, -6.298414],
]

export type Coverage = 'covered' | 'distant_land' | 'island' | 'water' | 'outside'

export function classifyCoverage(point: Position): Coverage {
  if (!Array.isArray(point) || point.length !== 2 || !point.every(Number.isFinite) || !inBounds(point))
    return 'outside'
  const land = landAt(point[0], point[1])
  if (land !== 'mainland') return land
  return coverageAnchors.some(anchor => distance(point, anchor) <= 10) ? 'covered' : 'distant_land'
}

export const waterMessage = 'Titik ini berada di perairan. Pilih lokasi di darat.'
export const islandMessage = 'Kepulauan Seribu belum dinilai karena akses kapal belum diperhitungkan.'

export function rejectionMessage(point: Position) {
  switch (classifyCoverage(point)) {
    case 'water': return waterMessage
    case 'island': return islandMessage
    case 'outside': return outsideMessage
    default: return undefined
  }
}

export function firstRejection(points: (Position | null)[]) {
  for (const point of points) {
    if (!point) continue
    const message = rejectionMessage(point)
    if (message) return message
  }
}

export function inArea(point: Position) {
  return !rejectionMessage(point)
}

export function requireCoverage(pins: { point: Position }[]) {
  for (const { point } of pins) {
    const message = rejectionMessage(point)
    if (message) throw new RangeError(message)
  }
}
