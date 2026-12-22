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

export async function loadNetwork() {
  async function read<T>(name: string): Promise<T[]> {
    const response = await fetch('/data/' + name + '.geojson')
    if (!response.ok) throw new Error(name)
    const { features } = await response.json()
    if (!Array.isArray(features) || !features.length) throw new Error(name)
    return features
  }
  const [stations, lines] = await Promise.all([read<Station>('stations'), read<Line>('lines')])
  return {
    stations,
    lines,
    modes: [...new Set(lines.map((l) => l.properties.mode))],
    stationById: new Map(stations.map((s) => [s.properties.id, s])),
    lineById: new Map(lines.map((l) => [l.properties.id, l.properties])),
  }
}

export type Network = Awaited<ReturnType<typeof loadNetwork>>
