import { classifyCoverage } from '../coverage.ts'
import { rating } from '../scoring.ts'
import { correctionText, metersText as meters } from '../distance.ts'
import { distance } from '@turf/distance'
import type { MultiPolygon, Polygon, Position } from 'geojson'
import type { TjIndex, TjResult } from '../../tj-scoring.js'
import type { TjZoneIndex } from '../tjIsochrones.ts'
import type { WalkingIndex } from '../isochrones.ts'
import { reportWalking } from '../walkingStatus.ts'
import type { Report } from '../scoring.ts'
import type { Station } from '../network.ts'
import { gateLabel, slots, weights, type Alternative, type NearestGates } from '../saw.ts'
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
} | {
  mode: 'tol' | 'gabungan'
  rows: Alternative[]
  nearest: NearestGates
  percent: number
  filters?: string[]
}

type Place = { name: string; point: Position; meters: number; distance: string }
type Zone = { geometry: Polygon | MultiPolygon; properties: { ringMeters: number } }
export type Candidate = SharedPin & {
  region?: string
  slot: string
  score: number
  options: number
  nearest: Place
  other?: Place
  zone?: Zone | null
  walk: string
}
type Metric = 'score' | 'nearest' | 'distance' | 'walk' | 'options' | 'other' | 'transit' | 'toll' | 'correction'
export type ComparisonSnapshot = {
  mode: Mode
  title: string
  pins: Candidate[]
  verdict: string
  rows: { key: Metric; name: string; values: string[] }[]
  winners: Partial<Record<Metric, number[]>>
  caveats: string[]
}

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

function access(source: Exclude<Source, { rows: Alternative[] }>, i: number, point: Position) {
  if (source.mode === 'tj') {
    const result = source.results[i]
    const nearest = result && closestStop(source.index, result)
    if (!result || !nearest) return
    const zone = source.zones?.lookup(result.nearestStops[0].cluster_id, point)
    const walk = zone ? 'Masuk zona jalan kaki ≤' + meters(zone.properties.ringMeters)
      : zone === null ? 'Di luar zona jalan kaki' : 'Garis lurus saja'
    return { nearest, zone, walk, score: result.total, options: result.brt_main_corridors.length }
  }
  const report = source.reports[i]
  const first = report?.nearest[0]
  if (!report || !first) return
  const { station } = first
  const { id, name } = station.properties
  const status = reportWalking(report, source.zones)
  const rings = source.zones?.rings(id)
  const zone = status.kind === 'covered' ? rings?.find(z => z.properties.ringMeters === status.radius)
    : status.kind === 'outside' || status.kind === 'detour' ? null : undefined
  return { nearest: place(name, station.geometry.coordinates, first.meters), zone, walk: status.summary,
    score: report.score, options: report.reachableModes.length }
}

function coverageNotes(pins: Candidate[]) {
  const distant = pins.filter(pin => classifyCoverage(pin.point) === 'distant_land')
  return distant.length
    ? ['Pin ' + distant.map(pin => pin.slot).join(', ') + ' di luar jangkauan jaringan terpetakan. Angkutan lokal mungkin tersedia.']
    : []
}

export function buildSummary(source: Source, input: (SharedPin & {
  index: number; other?: Place; region?: string
})[]): ComparisonSnapshot {
  if ('rows' in source) {
    const combined = source.mode === 'gabungan'
    const title = combined ? 'Kereta + Tol' : 'Tol'
    if (!input.length) throw new Error('Pilih lokasi')
    const selected = input.slice(0, 3).map(({ index }) => {
      const row = source.rows.find(item => item.index === index)
      if (!row || (combined && !row.result)) throw new Error('Skor belum tersedia')
      return row
    })
    const pins = selected.map((row, i) => {
      const gate = source.nearest[row.index]?.[0]
      if (row.score === null || !gate) throw new Error('Skor belum tersedia')
      const name = gateLabel(gate.name)
      return { slot: slots[i], point: row.point, label: cleanLabel(input[i].label) || 'Pin ' + slots[i],
        region: input[i].region, score: row.score, nearest: place(name, gate.coordinates, gate.meters), walk: '', options: 0 }
    })
    const rows: ComparisonSnapshot['rows'] = [
      { key: 'score', name: 'Skor / 100', values: pins.map(p =>
        combined ? p.score + ' · ' + rating(p.score) : String(p.score)) },
      { key: 'nearest', name: 'Akses masuk tol terdekat', values: pins.map(p => p.nearest.name) },
      { key: 'distance', name: 'Jarak garis lurus', values: pins.map(p => p.nearest.distance) },
    ]
    const w = weights(source.percent)
    if (combined) rows.push(
      { key: 'transit', name: 'Kereta ' + w.transit + '%', values: selected.map(r => String(r.transit)) },
      { key: 'toll', name: 'Tol ' + w.toll + '%', values: selected.map(r => String(r.toll)) },
      { key: 'correction', name: 'Pengurangan karena jarak ke jalan utama',
        values: selected.map(r => correctionText(r.result!)) },
    )
    const high = Math.max(...pins.map(p => p.score))
    const score = pins.flatMap((p, i) => p.score === high ? [i] : [])
    const verdict = pins.length === 1 ? title + ' · ' + high + '/100'
      : score.length === pins.length ? 'Semua skor sama.' : 'Skor tertinggi di ' + score.map(i => slots[i]).join(' dan ') + '.'
    const caveats = [
      ...coverageNotes(pins),
      'Jarak garis lurus dihitung ke awal akses masuk tol dari jalan umum, yang bisa berada sebelum gardu pembayaran. Jarak berkendara bisa lebih jauh.',
    ]
    if (combined && source.filters?.length) caveats.push('Moda terpilih · ' + source.filters.join(', '))
    return { mode: source.mode, title, pins, rows, winners: { score }, verdict, caveats }
  }
  const tj = source.mode === 'tj'
  const title = tj ? 'TransJakarta' : source.filters?.join(' + ') || 'Kereta'
  const pins = input.slice(0, 3).map(({ point, label, index, other, region }, i) => {
    const data = access(source, index, point)
    if (!data) throw new Error('Data akses belum tersedia')
    const distant = classifyCoverage(point) === 'distant_land'
    return { ...data, slot: slots[i], point, other, region,
      walk: distant ? 'Di luar jangkauan jaringan' : data.walk,
      label: cleanLabel(label) || (distant ? 'Pin ' + slots[i] : data.nearest.name) }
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
  const options = tj ? 'koridor utama' : 'jenis kereta'
  const extra = winners.options.length < pins.length ? ' ' + names(winners.options) + ' punya pilihan ' + options + ' terbanyak.'
    : winners.score.length < pins.length ? ' Skor tertinggi di ' + names(winners.score) + '.' : ''
  const single = tj ? first.nearest.distance + ' garis lurus ke ' + first.nearest.name
    : first.nearest.name + ' · ' + first.nearest.distance + ' garis lurus'
  const verdict = pins.length === 1 ? single
    : nearest + extra
  const rows: ComparisonSnapshot['rows'] = [
    { key: 'score', name: 'Skor / 100', values: pins.map(p => String(p.score)) },
    { key: 'nearest', name: tj ? 'Halte terdekat' : 'Stasiun terdekat', values: pins.map(p => p.nearest.name) },
    { key: 'distance', name: 'Jarak garis lurus', values: pins.map(p => p.nearest.distance) },
    { key: 'walk', name: 'Akses jalan kaki', values: pins.map(p => p.walk) },
    { key: 'options', name: tj ? 'Koridor utama' : 'Jenis kereta', values: pins.map(p => String(p.options)) },
  ]
  if (pins.some(p => p.other)) rows.push({ key: 'other', name: (tj ? 'Kereta' : 'TransJakarta') + ' terdekat (lurus)',
    values: pins.map(p => p.other ? p.other.name + '\n' + p.other.distance : 'Tidak tersedia') })
  const caveats = [
    ...coverageNotes(pins),
    tj ? 'Jarak garis lurus belum memperhitungkan penghalang jalan.'
      : 'Skor Kedekatan Transit memakai jarak lurus tanpa memperhitungkan penghalang jalan.',
    ...(source.mode === 'tj' && source.zones ? ['Bonus TJ menggunakan zona jalan kaki jika tersedia.'] : []),
    ...(pins.some(p => p.zone) ? ['Zona jalan kaki mengikuti jalan di peta. Periksa akses di lokasi.'] : []),
    'Skor tidak mencakup Mikrotrans, BisKita, banjir, atau kebisingan.',
  ]
  return { mode: source.mode, title, pins, rows, winners, verdict, caveats }
}
