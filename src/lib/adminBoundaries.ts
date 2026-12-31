import { feature, mesh } from 'topojson-client'
import type { GeometryCollection, Topology } from 'topojson-specification'
import type { MultiPolygon, Polygon, Position } from 'geojson'
import { contains, polygons } from './isochrones.ts'

export type AdminRegion = {
  osm_id: number
  label: string
  type: 'city' | 'regency'
  province_id: number
  province: string
}

type AdminTopology = Topology<{ regions: GeometryCollection<AdminRegion> }>

function bounds(ring: Position[]) {
  let west = Infinity, east = -Infinity, south = Infinity, north = -Infinity
  for (const [x, y] of ring) {
    west = Math.min(west, x)
    east = Math.max(east, x)
    south = Math.min(south, y)
    north = Math.max(north, y)
  }
  return { west, east, south, north }
}

export function parseAdminBoundaries(input: unknown) {
  const data = input as AdminTopology
  const regions = data?.objects?.regions
  const invalid = new Error('Data batas wilayah tidak valid')
  if (data?.type !== 'Topology' || !Array.isArray(data.arcs) || regions?.type !== 'GeometryCollection' ||
      !Array.isArray(regions.geometries) || !regions.geometries.length) throw invalid

  const areas = new Map<number, Polygon | MultiPolygon>()
  const districts: AdminRegion[] = []
  const parts = feature<AdminRegion>(data, regions).features.flatMap(({ geometry, properties: p }) => {
    if (!Number.isSafeInteger(p.osm_id) || areas.has(p.osm_id) || !Number.isSafeInteger(p.province_id) ||
        !['city', 'regency'].includes(p.type) || typeof p.label !== 'string' || !p.label.trim() ||
        typeof p.province !== 'string' || !p.province.trim() ||
        (geometry?.type !== 'Polygon' && geometry?.type !== 'MultiPolygon') || !geometry.coordinates.length) {
      throw invalid
    }
    areas.set(p.osm_id, geometry)
    districts.push(p)
    return polygons(geometry).map(coordinates => {
      if (!coordinates.length) throw invalid
      for (const ring of coordinates) {
        if (ring.length < 4 || ring[0][0] !== ring.at(-1)![0] || ring[0][1] !== ring.at(-1)![1] ||
            ring.some(pair => pair.length !== 2 || !pair.every(Number.isFinite))) throw invalid
      }
      return { ...bounds(coordinates[0]), geometry: { type: 'Polygon' as const, coordinates }, region: p }
    })
  })

  function lookupAdminBoundary(lat: number, lon: number): AdminRegion | null {
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null
    let match: AdminRegion | null = null
    for (const part of parts) {
      if (lon < part.west || lon > part.east || lat < part.south || lat > part.north) continue
      if (contains(part, [lon, lat])) {
        if (match && match !== part.region) return null
        match = part.region
      }
    }
    return match
  }

  function innerlines(crossProvince: boolean) {
    return mesh(data, regions, (a, b) => a !== b &&
      ((a.properties as AdminRegion).province_id !== (b.properties as AdminRegion).province_id) === crossProvince)
  }

  function tintedAreas(points: (Position | null)[]) {
    const selected = new Map<number, Polygon | MultiPolygon>()
    for (const point of points.slice(0, 2)) {
      if (!point) continue
      const region = lookupAdminBoundary(point[1], point[0])
      if (region) selected.set(region.osm_id, areas.get(region.osm_id)!)
    }
    return selected
  }

  function formatRegion(region: AdminRegion | null) {
    return region ? region.label + ' · ' + region.province : 'Di luar cakupan wilayah'
  }

  function regionText([lon, lat]: Position) {
    return formatRegion(lookupAdminBoundary(lat, lon))
  }

  return {
    districts, geometryFor: (id: number) => areas.get(id), formatRegion,
    lookupAdminBoundary, regionText, tintedAreas, province: innerlines(true), regency_city: innerlines(false),
  }
}

export type AdminData = ReturnType<typeof parseAdminBoundaries>
