import { fetchRailFile } from './railSnapshot.ts'
import type { Feature, MultiPolygon, Polygon, Position } from 'geojson'
import type { Network } from './network.ts'

const radii = [400, 800, 1200] as const
export type Radius = typeof radii[number]
export type Zone = Feature<Polygon | MultiPolygon, {
  stationId: string
  ringMeters: Radius
  snapMeters: number
  reachableNodes: number
  areaM2: number
  fallbackSnap: boolean
  originalSnapMeters?: number
}>

export function validRing(ring: Position[]) {
  return Array.isArray(ring) && ring.length >= 4 &&
    ring.every(p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) &&
      p[0] >= 106.2 && p[0] <= 107.35 && p[1] >= -6.95 && p[1] <= -5.85) &&
    ring[0][0] === ring.at(-1)![0] && ring[0][1] === ring.at(-1)![1] &&
    new Set(ring.map(p => p.join(','))).size >= 3
}

export function polygons(geometry: Zone['geometry']) {
  if (geometry.type === 'Polygon') return [geometry.coordinates]
  if (geometry.type === 'MultiPolygon') return geometry.coordinates
  return []
}

// Ray crossings alternate between interior and exterior, including holes.
// Points on a segment belong to the zone even on the boundary of a hole.
export function contains(zone: Pick<Zone, 'geometry'>, [x, y]: Position) {
  return polygons(zone.geometry).some(polygon => {
    let inside = false
    for (const ring of polygon) {
      for (let i = 1; i < ring.length; i++) {
        const [a, b] = ring[i - 1], [c, d] = ring[i]
        if ((x - a) * (d - b) === (y - b) * (c - a) &&
            x >= Math.min(a, c) && x <= Math.max(a, c) &&
            y >= Math.min(b, d) && y <= Math.max(b, d)) return true
        if ((b > y) !== (d > y) && x < a + (y - b) * (c - a) / (d - b)) inside = !inside
      }
    }
    return inside
  })
}

export function indexZones(collection: { type: string; features: Zone[] }, network: Network) {
  const invalid = new Error('Data zona jalan kaki tidak valid')
  if (collection?.type !== 'FeatureCollection' || !Array.isArray(collection.features) ||
      collection.features.length !== network.stationById.size * radii.length) throw invalid
  const groups = new Map<string, Zone[]>()
  for (const feature of collection.features) {
    const p = feature?.properties
    if (feature?.type !== 'Feature' || !feature.geometry || !p ||
        !network.stationById.has(p.stationId) || !radii.includes(p.ringMeters) ||
        !Number.isFinite(p.snapMeters) || p.snapMeters < 0 ||
        !Number.isInteger(p.reachableNodes) || p.reachableNodes < 0 ||
        !Number.isFinite(p.areaM2) || p.areaM2 <= 0 || typeof p.fallbackSnap !== 'boolean' ||
        (p.fallbackSnap && (p.snapMeters > 150 || typeof p.originalSnapMeters !== 'number' ||
          !Number.isFinite(p.originalSnapMeters) || p.originalSnapMeters < 0 ||
          p.originalSnapMeters > p.snapMeters))) throw invalid
    const parts = polygons(feature.geometry)
    if (!Array.isArray(parts) || !parts.length || !parts.every(part =>
      Array.isArray(part) && part.length && part.every(validRing))) throw invalid
    const rings = groups.get(p.stationId) ?? []
    if (rings.some(z => z.properties.ringMeters === p.ringMeters)) throw invalid
    rings.push(feature)
    groups.set(p.stationId, rings)
  }
  for (const rings of groups.values()) rings.sort((a, b) => a.properties.ringMeters - b.properties.ringMeters)
  return {
    rings: (id: string) => groups.get(id) ?? [],
    lookup: (id: string, point: Position) =>
      groups.get(id)?.find(zone => contains(zone, point))?.properties.ringMeters,
  }
}

export type WalkingIndex = ReturnType<typeof indexZones>

export async function loadZones(network: Network, signal: AbortSignal) {
  const response = await fetchRailFile('/data/walk-isochrones.geojson', 'walking', signal)
  if (!response.ok) throw new Error('Zona jalan kaki belum tersedia')
  return indexZones(await response.json(), network)
}
