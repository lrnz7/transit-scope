import type { Feature, Point, Position } from 'geojson'

export type Gate = Feature<Point, { id: string; name: string | null }>

export function weights(percent: number) {
  const transit = Number.isFinite(percent) ? Math.max(0, Math.min(100, Math.round(percent))) : 50
  return { transit, toll: 100 - transit }
}

export const presets = [
  { name: 'Pro-Transit', ...weights(70) },
  { name: 'Seimbang', ...weights(50) },
  { name: 'Fokus Akses Tol', ...weights(30) },
]

export function tollScore(meters: number) {
  return Math.round(100 * Math.max(0, 1 - Math.max(0, meters) / 5000))
}

export function nearestGates([lon, lat]: Position, gates?: Gate[] | null) {
  const scale = (Math.PI * 6371008.8) / 180
  return (gates ?? [])
    .map(({ geometry, properties }) => {
      const [x, y] = geometry.coordinates
      const dx = (x - lon) * Math.cos(((y + lat) * Math.PI) / 360)
      return {
        name: properties.name ?? properties.id,
        coordinates: geometry.coordinates,
        meters: scale * Math.hypot(dx, y - lat),
      }
    })
    .sort((a, b) => a.meters - b.meters)
    .slice(0, 3)
    .map((gate) => ({ ...gate, meters: Math.round(gate.meters), score: tollScore(gate.meters) }))
}

export function nearestGate(point: Position, gates?: Gate[] | null) {
  return nearestGates(point, gates)[0] ?? null
}

export type NearestGates = Record<'A' | 'B', ReturnType<typeof nearestGates>>

export function classify(transit: number, toll: number) {
  if (Math.max(transit, toll) < 40) return 'Terisolasi'
  if (transit - toll >= 20) return 'Transit-Oriented'
  if (toll - transit >= 20) return 'Bergantung Mobil'
  return 'Akses Seimbang'
}

export function saw(transit: number | null, toll: number | null, percent: number) {
  if (transit === null || toll === null) return null
  const w = weights(percent)
  return {
    score: Math.round((transit * w.transit + toll * w.toll) / 100),
    label: classify(transit, toll),
  } as const
}
