import { circle } from '@turf/circle'
import { distance } from '@turf/distance'
import type { Position } from 'geojson'
import type { Station } from './network.ts'

export const radii = [400, 800, 1500] as const
export const metersPerMinute = 80

export function distanceScore(meters: number) {
  if (meters <= 400) return 60
  if (meters <= 800) return 59 - Math.round((14 * (meters - 401)) / 399)
  if (meters <= 1500) return 44 - Math.round((24 * (meters - 801)) / 699)
  return Math.max(0, 19 - Math.round((19 * (meters - 1501)) / 1499))
}

export function analyze(point: Position, stations: Station[], enabled: string[]) {
  const ranked = stations
    .filter((s) => s.properties.modes.some((m) => enabled.includes(m)))
    .map((station) => {
      const meters = Math.round(distance(point, station, { units: 'meters' }))
      return { station, meters, minutes: Math.ceil(meters / metersPerMinute) }
    })
    .sort((a, b) => a.meters - b.meters)

  const nearby = ranked.filter((item) => item.meters <= radii[2])
  const modes = new Set(
    nearby.flatMap(({ station }) => station.properties.modes.filter((m) => enabled.includes(m))),
  )
  const proximity = distanceScore(ranked[0]?.meters ?? Infinity)
  const diversity = [0, 10, 18, 25][Math.min(modes.size, 3)]
  const hub = nearby.find((item) => item.station.properties.is_hub)?.station ?? null
  const bonus = hub ? 15 : 0
  const score = proximity + diversity + bonus
  return {
    point,
    score,
    proximity,
    diversity,
    bonus,
    hub,
    reachableModes: [...modes],
    nearest: ranked.slice(0, 3),
    buffers: radii.map((radius) => circle(point, radius, { steps: 96, units: 'meters' })),
    rating: score >= 85 ? 'Sangat baik' : score >= 70 ? 'Baik' : score >= 45 ? 'Cukup' : 'Terbatas',
  }
}

export type Report = ReturnType<typeof analyze>

export type Slot = 'A' | 'B'
export type Reports = Record<Slot, Report | null>

export function compare({ A, B }: Reports) {
  if (!A || !B || !A.nearest.length || !B.nearest.length) return null
  const difference = Math.abs(A.score - B.score)
  const winner: Slot | null = difference === 0 ? null : A.score > B.score ? 'A' : 'B'
  return { winner, difference }
}
