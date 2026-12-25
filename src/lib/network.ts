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

async function read<T>(name: string): Promise<T[]> {
  const response = await fetch('/data/' + name + '.geojson', { signal: AbortSignal.timeout?.(10000) })
  if (!response.ok) throw new Error(name)
  const { features } = await response.json()
  if (!Array.isArray(features) || !features.length) throw new Error(name)
  return features
}

let pending: Promise<Station[]> | undefined
export function loadStations() {
  return pending ??= read<Station>('stations').then(stations => {
    if (!stations.every(s => s?.geometry?.type === 'Point' && s.geometry.coordinates.length === 2 &&
      s.geometry.coordinates.every(Number.isFinite) && typeof s.properties.name === 'string')) throw new Error('stations')
    return stations
  }).catch(error => {
    pending = undefined
    throw error
  })
}

export async function loadNetwork() {
  const [stations, lines] = await Promise.all([loadStations(), read<Line>('lines')])
  return {
    stations,
    lines,
    modes: [...new Set(lines.map((l) => l.properties.mode))],
    stationById: new Map(stations.map((s) => [s.properties.id, s])),
    lineById: new Map(lines.map((l) => [l.properties.id, l.properties])),
  }
}

export type Network = Awaited<ReturnType<typeof loadNetwork>>
