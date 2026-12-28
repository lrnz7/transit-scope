import type { Feature, Point, Position } from 'geojson'

export type Gate = Feature<Point, { id: string; name: string | null }>

export function weights(percent: number) {
  const transit = Number.isFinite(percent) ? Math.max(0, Math.min(100, Math.round(percent))) : 50
  return { transit, toll: 100 - transit }
}

export const presets = [
  { name: 'Naik transportasi umum', ...weights(70) },
  { name: 'Seimbang', ...weights(50) },
  { name: 'Prioritas akses tol', ...weights(30) },
]

export function tollScore(meters: number) {
  return Math.round(100 * Math.max(0, 1 - Math.max(0, meters) / 5000))
}

export function gateName(name: string | null) {
  const label = name?.trim()
  return !label || /^(node|way|relation)\/\d+$/i.test(label) ? null : label
}

export function gateLabel(name: string | null) {
  return gateName(name) ?? 'Nama belum tersedia'
}

export function nearestGates([lon, lat]: Position, gates?: Gate[] | null) {
  const scale = (Math.PI * 6371008.8) / 180
  return (gates ?? [])
    .map(({ geometry, properties }) => {
      const [x, y] = geometry.coordinates
      const dx = (x - lon) * Math.cos(((y + lat) * Math.PI) / 360)
      return {
        name: gateLabel(properties.name),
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

export type NearestGates = ReturnType<typeof nearestGates>[]

export function classify(transit: number, toll: number) {
  if (Math.max(transit, toll) < 40) return 'Akses terbatas'
  if (transit - toll >= 20) return 'Ramah transportasi umum'
  if (toll - transit >= 20) return 'Lebih enak bawa mobil'
  return 'Akses seimbang'
}

export function arterialFactor(meters: number) {
  if (!Number.isFinite(meters) || meters <= 250) return 1
  return 1 - Math.min(1, (meters - 250) / 1750) * 0.25
}

export function saw(
  transit: number | null,
  toll: number | null,
  percent: number,
  arterialMeters: number | null = null,
) {
  if (transit === null || toll === null) return null
  const w = weights(percent)
  const rawSawScore = (transit * w.transit + toll * w.toll) / 100
  const factor = arterialFactor(arterialMeters ?? 0)
  return {
    provisional: arterialMeters === null,
    rawSawScore,
    factor,
    correction: Number(((1 - factor) * 100).toFixed(2)),
    score: Math.round(rawSawScore * factor),
    label: classify(transit, toll),
  }
}

export function rankAlternatives<T extends { score: number | null }>(items: T[]) {
  return [...items].sort((a, b) => (b.score ?? -1) - (a.score ?? -1))
}

export const slots = ['A', 'B', 'C', 'D', 'E'] as const

export type Alternative = {
  index: number
  point: Position
  label: string
  transit: number | null
  toll: number | null
  arterialMeters: number | null
  result: ReturnType<typeof saw>
  score: number | null
}

export function sawCsv(rows: Alternative[], percent: number) {
  const w = weights(percent)
  const records = rows.map(({ index, label, point, transit, toll, arterialMeters, result }) => {
    const safeLabel = /^\s*[=+@\t\r-]/.test(label) ? "'" + label : label
    return [
      slots[index],
      safeLabel,
      point[1],
      point[0],
      w.transit,
      w.toll,
      transit,
      toll,
      result?.rawSawScore,
      arterialMeters == null ? null : Math.round(arterialMeters),
      result?.correction,
      result?.score,
    ]
  })
  const header = [
    'Pin',
    'Label',
    'Lintang',
    'Bujur',
    'Bobot Transit (%)',
    'Bobot Tol (%)',
    'Transit',
    'Tol',
    'SAW awal',
    'Arteri (m)',
    'Potongan (%)',
    'Skor akhir',
  ]
  return (
    '\uFEFFsep=;\r\n' +
    [header, ...records]
      .map((row) =>
        row
          .map((value) => {
            const text = typeof value === 'number' ? String(value).replace('.', ',') : (value ?? '')
            return '"' + text.replaceAll('"', '""') + '"'
          })
          .join(';'),
      )
      .join('\r\n')
  )
}
