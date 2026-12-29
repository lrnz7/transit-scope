import type { Position } from 'geojson'
import manifest from '../../scripts/dataset-manifest.json' with { type: 'json' }

const [south, west, north, east] = manifest.find(entry => entry.id === 'arterial-roads')!.bbox!

function outsideArterial([lon, lat]: Position) {
  return lon < west || lon > east || lat < south || lat > north
}

export function arterialLabel(point: Position, meters: number) {
  if (outsideArterial(point))
    return 'Di luar cakupan jalan utama'
  return 'Jalan utama ' + roadDistanceText(meters)
}

const kilometers = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 })

export function metersText(meters: number) {
  const rounded = Math.round(meters)
  return rounded < 1000 ? rounded + ' m' : kilometers.format(rounded / 1000) + ' km'
}

export function roadDistanceText(meters: number) {
  const label = metersText(meters)
  if (meters > 250 && label === '250 m') return '>250 m'
  if (meters > 1000 && label === '1 km') return '>1 km'
  return label
}

export function correctionText({ factor, correction }: { factor: number; correction: number }) {
  if (factor < 1 && correction === 0) return '<0,01%'
  return correction.toLocaleString('id-ID') + '%'
}

export function arterialDetail(point: Position, meters: number, result: Parameters<typeof correctionText>[0]) {
  const label = arterialLabel(point, meters)
  if (outsideArterial(point)) {
    const deduction = meters >= 2000 ? 'potongan maks. 25%' : 'potongan ' + correctionText(result)
    return label + ' (sementara pakai ' + deduction + ')'
  }
  if (meters <= 250) return label + ' (tanpa potongan hingga 250 m)'
  if (meters >= 2000) return label + ' (potongan maks. 25% mulai 2.000 m)'
  return label + ' (potongan ' + correctionText(result) + ', naik linear dari 0% di 250 m hingga 25% di 2.000 m)'
}
