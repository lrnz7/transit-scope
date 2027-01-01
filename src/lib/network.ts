import { inBounds } from './coverage.ts'
import { fetchRailFile } from './railSnapshot.ts'
import type { Feature, LineString, Point } from 'geojson'

export type Station = Feature<
  Point,
  {
    id: string
    name: string
    city: string
    region: string
    modes: string[]
    corridors: string[]
    is_hub: boolean
    neighbors: Record<string, { prev: string | null; next: string | null }>
  }
>

export type Line = Feature<
  LineString,
  {
    id: string
    name: string
    mode: string
    stations: string[]
    color?: string
  }
>

export function stationRoutes({ corridors, neighbors }: Station['properties']) {
  const routes = corridors.map(id => ({ id, ...neighbors[id] }))
  const main = routes.find(route => route.id === 'cikarang')
  const senen = routes.find(route => route.id === 'cikarang-senen')
  if (main?.prev === null && main.next && senen?.next === null && senen.prev && senen.prev !== main.next) {
    main.prev = senen.prev
    return routes.filter(route => route !== senen)
  }
  return routes
}

async function read<T>(name: string): Promise<T[]> {
  const signal = AbortSignal.timeout?.(10000)
  const response = name === 'stations'
    ? await fetchRailFile('/data/stations.geojson', 'stations', signal)
    : await fetch('/data/' + name + '.geojson', { signal })
  if (!response.ok) throw new Error(name)
  const { type, features } = await response.json()
  if (type !== 'FeatureCollection' || !Array.isArray(features) || !features.length) throw new Error(name)
  return features
}

const text = (v: unknown) => typeof v === 'string' && !!v.trim()
const names = (v: unknown) => Array.isArray(v) && v.length > 0 && v.every(text) &&
  new Set(v).size === v.length
const coordinate = (v: unknown) => Array.isArray(v) && v.length === 2 && v.every(Number.isFinite) &&
  inBounds(v)

function validStation(s: Station) {
  const p = s?.properties
  return s?.type === 'Feature' && s.geometry?.type === 'Point' && coordinate(s.geometry.coordinates) &&
    text(p?.id) && text(p.name) && text(p.city) && text(p.region) && typeof p.is_hub === 'boolean' &&
    names(p.modes) && names(p.corridors) && !!p.neighbors
}

let pending: Promise<Station[]> | undefined
export function loadStations() {
  return pending ??= read<Station>('stations').then(stations => {
    if (!stations.every(validStation)) throw new Error('stations')
    return stations
  }).catch(error => {
    pending = undefined
    throw error
  })
}

export async function loadNetwork() {
  try {
    const [stations, lines] = await Promise.all([loadStations(), read<Line>('lines')])
    const stationById = new Map(stations.map(s => [s.properties.id, s]))
    const lineById = new Map<string, Line['properties']>()
    if (stationById.size !== stations.length) throw new Error('Duplicate station')
    for (const line of lines) {
      const p = line?.properties
      const coords = line?.geometry?.coordinates
      if (line?.type !== 'Feature' || line.geometry?.type !== 'LineString' ||
          !Array.isArray(coords) || coords.length < 2 || !coords.every(coordinate) ||
          !text(p?.id) || !text(p.name) || !text(p.mode) || lineById.has(p.id) ||
          !names(p.stations) || p.stations.length < 2) throw new Error('Invalid line')
      lineById.set(p.id, p)
      for (const [i, id] of p.stations.entries()) {
        const station = stationById.get(id)?.properties
        const links = station?.neighbors[p.id]
        if (!station?.corridors.includes(p.id) || links?.prev !== (p.stations[i - 1] ?? null) ||
            links.next !== (p.stations[i + 1] ?? null)) throw new Error('Invalid neighbors')
      }
    }
    for (const { properties: p } of stations) {
      const modes = new Set(p.corridors.map(id => {
        const line = lineById.get(id)
        if (!line?.stations.includes(p.id)) throw new Error('Invalid corridor')
        return line.mode
      }))
      if (modes.size !== p.modes.length || !p.modes.every(m => modes.has(m)))
        throw new Error('Invalid modes')
    }
    return { stations, lines, modes: [...new Set(lines.map(l => l.properties.mode))], stationById, lineById }
  } catch (error) {
    // Retry both files if the cached stations and the new lines disagree.
    pending = undefined
    throw error
  }
}

export type Network = Awaited<ReturnType<typeof loadNetwork>>
