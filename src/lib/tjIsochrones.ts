import { closestPlatform } from './tjPlatform.ts'
import type { Feature, FeatureCollection, MultiPolygon, Polygon, Position } from 'geojson'
import type { BonusZone, TjIndex } from '../tj-scoring.js'
import { contains, polygons, validRing } from './isochrones.ts'
import retainedClusters from '../../scripts/tj-retained-clusters.json' with { type: 'json' }

const retained = new Map(Object.entries(retainedClusters))
const radii = [800, 1000, 1200] as const
type Radius = typeof radii[number]
type Area = Polygon | MultiPolygon
interface Properties {
  cluster_id: string
  stop_ids: string[]
  ringMeters: Radius
  estimate_mode: 'network'
}
type Zone = Feature<Area, Properties>
type Collection = FeatureCollection<Area, Properties> & {
  snapshot: string
  stops_sha256: string
  attribution: string
  skipped_euclidean?: Record<string, string>
}

export function productionClusters(index: TjIndex) {
  const regional = new Set<string>()
  for (const { stops } of index.clusters.values()) {
    for (const { properties: p } of stops) {
      if (p.boardable_tiers.length === 1 && p.boardable_tiers[0] === 'transjabodetabek')
        for (const route of p.boardable_routes) regional.add(route)
    }
  }
  const expected = new Map<string, string[]>()
  for (const { id, verified, stops } of index.clusters.values()) {
    if (!id.trim() || expected.has(id) || !stops.length ||
        stops.some(s => s.properties.cluster_id !== id || !s.properties.stop_id.trim()))
      throw new Error('Referensi klaster TJ tidak valid')
    if (!verified) {
      const routes = new Set(stops.flatMap(s => s.properties.boardable_routes.filter(r => regional.has(r))))
      if (routes.size < 2) {
        const xy = retained.get(id)
        if (!xy) continue
        const [stop] = stops
        if (stops.length !== 1 || stop.properties.stop_id !== id || stop.lon !== xy[0] || stop.lat !== xy[1])
          throw new Error('Posisi atau anggota klaster TJ berubah: ' + id)
      }
    }
    expected.set(id, stops.map(s => s.properties.stop_id).sort())
  }
  if (!expected.size) throw new Error('Cakupan halte TJ kosong')
  return expected
}

function ringArea(ring: Position[]) {
  if (!validRing(ring)) return NaN
  const [x, y] = ring[0]
  let area = 0
  for (let i = 1; i < ring.length; i++) {
    const [a, b] = ring[i - 1], [c, d] = ring[i]
    area += (a - x) * (d - y) - (c - x) * (b - y)
  }
  return Math.abs(area) / 2
}

function validPart(part: Position[][]) {
  if (!Array.isArray(part) || !part.length) return false
  const areas = part.map(ringArea)
  return areas.every(area => area > 0) && areas[0] > areas.slice(1).reduce((sum, area) => sum + area, 0)
}

export function indexTjZones(data: Collection, expected: Map<string, string[]>, digest: string) {
  const invalid = new Error('Zona TJ tidak cocok dengan data halte')
  const skipped = data?.skipped_euclidean ?? {}
  if (typeof skipped !== 'object' || skipped === null || Array.isArray(skipped)) throw invalid
  const skippedKeys = Object.keys(skipped)
  if (data?.type !== 'FeatureCollection' || !Array.isArray(data.features) ||
      !expected.size || skippedKeys.some(k => !expected.has(k) || typeof skipped[k] !== 'string' || !skipped[k].trim()) ||
      data.features.length !== (expected.size - skippedKeys.length) * radii.length ||
      !/^[a-f0-9]{64}$/.test(digest) || data.stops_sha256 !== digest ||
      typeof data.snapshot !== 'string' || !data.snapshot.trim() ||
      typeof data.attribution !== 'string' || !data.attribution.includes('OpenStreetMap')) throw invalid
  const groups = new Map<string, Map<Radius, Zone>>()
  for (const zone of data.features) {
    const p = zone?.properties
    const ids = expected.get(p?.cluster_id)
    if (zone?.type !== 'Feature' || !zone.geometry || !ids || p.estimate_mode !== 'network' ||
        !radii.includes(p.ringMeters) || !Array.isArray(p.stop_ids) ||
        p.stop_ids.length !== ids.length || !ids.every((id, i) => id === p.stop_ids[i])) throw invalid
    const parts = polygons(zone.geometry)
    if (!Array.isArray(parts) || !parts.length || !parts.every(validPart)) throw invalid
    const rings = groups.get(p.cluster_id) ?? new Map<Radius, Zone>()
    if (rings.has(p.ringMeters)) throw invalid
    rings.set(p.ringMeters, zone)
    groups.set(p.cluster_id, rings)
  }
  if (skippedKeys.some(k => groups.has(k)) || groups.size + skippedKeys.length !== expected.size) throw invalid
  const bonusZone: BonusZone = (key, radius, point) => {
    const zone = groups.get(key)?.get(radius)
    return zone && contains(zone, point)
  }
  function nearby(index: TjIndex, point: Position) {
    const ranked = []
    for (const [id, rings] of groups) {
      const platform = closestPlatform(index, id, point)
      if (!platform || platform.meters > 1200) continue
      const { closestStop, meters, stops } = platform
      const name = closestStop.properties.stop_name
      const facilities = new Set(stops.map(s => s.properties.stop_name.replace(/ Arah .+$/, '')))
      const zoneName = stops.length === 1 ? name : facilities.size === 1
        ? [...facilities][0] : 'gabungan ' + stops.length + ' peron'
      ranked.push({ id, meters, name, zoneName, rings })
    }
    return ranked.sort((a, b) => a.meters - b.meters).slice(0, 3)
  }
  function lookup(id: string, point: Position) {
    const rings = groups.get(id)
    if (!rings) return undefined
    return radii.map(r => rings.get(r)!).find(zone => contains(zone, point)) ?? null
  }
  return { nearby, bonusZone, lookup, skipped: new Map(Object.entries(skipped)) }
}

export type TjZoneIndex = ReturnType<typeof indexTjZones>

export type NearbyZones = ReturnType<TjZoneIndex['nearby']>

export async function loadTjZones(index: TjIndex, signal: AbortSignal, integrity: string) {
  const digest = await index.stopsSha256
  signal.throwIfAborted()
  if (!digest) throw new Error('SHA halte TJ tidak tersedia')
  const response = await fetch('/data/tj-isochrones.geojson', { signal, integrity })
  if (response.status !== 200 || response.headers.get('content-type')?.includes('text/html')) {
    throw new Error('Zona TJ belum tersedia')
  }
  const data = await response.json()
  signal.throwIfAborted()
  return indexTjZones(data, productionClusters(index), digest)
}
