import { distance } from '@turf/distance'
import type { MultiPolygon, Polygon, Position } from 'geojson'
import type { TjIndex, TjResult } from '../../tj-scoring.js'
import type { TjZoneIndex } from '../tjIsochrones.ts'
import type { WalkingIndex } from '../isochrones.ts'
import type { Report } from '../scoring.ts'
import type { Station } from '../network.ts'
import { slots } from '../saw.ts'
import { cleanLabel, type Mode, type SharedPin } from './shareUrl.ts'

export type Source = {
  mode: 'rel'
  reports: (Report | null)[]
  zones?: WalkingIndex | null
  filters?: string[]
} | {
  mode: 'tj'
  results: (TjResult | null)[]
  index: TjIndex
  zones?: TjZoneIndex | null
}

type Place = { name: string; point: Position; meters: number; distance: string }
type Zone = { geometry: Polygon | MultiPolygon; properties: { ringMeters: number } }
export type Candidate = SharedPin & {
  slot: string
  score: number
  options: number
  nearest: Place
  other?: Place
  zone?: Zone | null
  walk: string
}
type Metric = 'score' | 'nearest' | 'distance' | 'walk' | 'options' | 'other'
export type ComparisonSnapshot = {
  mode: Mode
  title: string
  pins: Candidate[]
  verdict: string
  rows: { key: Metric; name: string; values: string[] }[]
  winners: Partial<Record<Metric, number[]>>
  caveats: string[]
}

export const meters = (n: number) => Math.round(n).toLocaleString('id-ID') + ' m'
function place(name: string, point: Position, value: number): Place {
  return { name, point, meters: Math.round(value), distance: meters(value) }
}

function closestStop(index: TjIndex, result: TjResult) {
  const first = result.nearestStops[0]
  if (!first) return
  const stop = index.clusters.get(first.cluster_id)?.stops.find(s => s.properties.stop_id === first.stop_id)
  if (stop) return place(first.stop_name, [stop.lon, stop.lat], first.distanceM)
}

export function partnerFacts(points: Position[], data: Station[] | TjIndex) {
  return points.map(point => {
    if (!Array.isArray(data)) return closestStop(data, data.score(point[1], point[0]))
    let best: Place | undefined
    for (const station of data) {
      const d = Math.round(distance(point, station, { units: 'meters' }))
      if (!best || d < best.meters) best = place(station.properties.name, station.geometry.coordinates, d)
    }
    return best
  })
}

function access(source: Source, i: number, point: Position) {
  if (source.mode === 'tj') {
    const result = source.results[i]
    const nearest = result && closestStop(source.index, result)
    if (!result || !nearest) return
    const zone = source.zones?.lookup(result.nearestStops[0].cluster_id, point)
    return { nearest, zone, score: result.total, options: result.brt_main_corridors.length }
  }
  const report = source.reports[i]
  const first = report?.nearest[0]
  if (!report || !first) return
  const { station, meters } = first
  const { id, name } = station.properties
  const bucket = source.zones?.lookup(id, point)
  const zone = source.zones ? source.zones.rings(id).find(z => z.properties.ringMeters === bucket) ?? null : undefined
  return { nearest: place(name, station.geometry.coordinates, meters), zone,
    score: report.score, options: report.reachableModes.length }
}

export function buildSummary(source: Source, input: (SharedPin & { index: number; other?: Place })[]): ComparisonSnapshot {
  const tj = source.mode === 'tj'
  const title = tj ? 'TransJakarta' : source.filters?.join(' + ') || 'Rel'
  const pins = input.slice(0, 3).map(({ point, label, index, other }, i) => {
    const data = access(source, index, point)
    if (!data) throw new Error('Data akses belum tersedia')
    const { zone, nearest } = data
    const walk = zone ? 'Masuk zona jalan kaki ≤' + meters(zone.properties.ringMeters) + ' (OSM)'
      : zone === null ? 'Di luar zona OSM' : 'Garis lurus saja'
    return { ...data, slot: slots[i], point, other, walk, label: cleanLabel(label) || nearest.name }
  })
  if (!pins.length) throw new Error('Pilih lokasi')
  function best(values: number[], min = false) {
    const target = min ? Math.min(...values) : Math.max(...values)
    return values.flatMap((v, i) => v === target ? [i] : [])
  }
  const winners = {
    score: best(pins.map(p => p.score)),
    distance: best(pins.map(p => p.nearest.meters), true),
    options: best(pins.map(p => p.options)),
  }
  const first = pins[0]
  const stop = tj ? 'halte' : 'stasiun'
  const names = (indices: number[]) => indices.map(i => pins[i].slot).join(' dan ')
  const nearest = winners.distance.length === pins.length ? 'Semua lokasi sama dekat dengan ' + stop + '.'
    : names(winners.distance) + ' paling dekat dengan ' + stop + '.'
  const options = tj ? 'koridor BRT' : 'moda rel'
  const extra = winners.options.length < pins.length ? ' ' + names(winners.options) + ' punya pilihan ' + options + ' terbanyak.'
    : winners.score.length < pins.length ? ' Skor tertinggi di ' + names(winners.score) + '.' : ''
  const verdict = pins.length === 1 ? first.nearest.distance + ' garis lurus ke ' + first.nearest.name
    : nearest + extra
  const rows: ComparisonSnapshot['rows'] = [
    { key: 'score', name: 'Skor / 100', values: pins.map(p => String(p.score)) },
    { key: 'nearest', name: tj ? 'Halte terdekat' : 'Stasiun terdekat', values: pins.map(p => p.nearest.name) },
    { key: 'distance', name: 'Jarak lurus', values: pins.map(p => p.nearest.distance) },
    { key: 'walk', name: 'Akses jalan kaki', values: pins.map(p => p.walk) },
    { key: 'options', name: tj ? 'Koridor BRT' : 'Moda rel', values: pins.map(p => String(p.options)) },
  ]
  if (pins.some(p => p.other)) rows.push({ key: 'other', name: (tj ? 'Rel' : 'TJ') + ' terdekat (lurus)',
    values: pins.map(p => p.other ? p.other.name + '\n' + p.other.distance : 'Tidak tersedia') })
  const caveats = [
    tj ? 'Jarak lurus belum memperhitungkan penghalang jalan.'
      : 'Skor Kedekatan Transit memakai jarak lurus tanpa memperhitungkan penghalang jalan.',
    ...(!tj && pins.some(p => p.nearest.meters <= 800 && !p.zone) ?
      [source.zones ? 'Ada pin dekat stasiun di luar zona jalan kaki 1.200 m.'
        : 'Akses jalan kaki belum terverifikasi.'] : []),
    ...(source.mode === 'tj' && source.zones ? ['Bonus TJ menggunakan zona jalan kaki jika tersedia.'] : []),
    ...(pins.some(p => p.zone) ? ['Zona jalan kaki mengikuti jalan di peta. Periksa akses di lokasi.'] : []),
    'Skor tidak mencakup Mikrotrans, BisKita, banjir, atau kebisingan.',
  ]
  return { mode: source.mode, title, pins, rows, winners, verdict, caveats }
}
