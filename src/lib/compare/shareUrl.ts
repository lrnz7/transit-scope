import type { Position } from 'geojson'
import { slots } from '../saw.ts'

export const labelLimit = 24
export type Mode = 'rel' | 'tj'
export type SharedPin = { point: Position; label: string }
export type SharedView = { mode: Mode; pins: SharedPin[]; filters?: string[] }

export function cleanLabel(value: string, editing = false) {
  const text = value.normalize('NFC').replace(/[\p{Cc}\p{Cf}\p{Cs}\s]+/gu, ' ').trimStart()
  const short = [...text].slice(0, labelLimit).join('')
  return editing ? short : short.trimEnd()
}

export function inArea([lon, lat]: Position) {
  return lon >= 106.2 && lon <= 107.35 && lat >= -6.95 && lat <= -5.85
}

export function encodeShareUrl(base: string, { mode, pins, filters }: SharedView) {
  const url = new URL(base)
  url.hash = ''
  url.search = '?m=' + mode
  if (mode === 'rel' && filters?.length) url.searchParams.set('f', filters.join(','))
  for (const { point, label } of pins.slice(0, slots.length)) {
    if (!inArea(point)) throw new RangeError('Lokasi di luar Jabodetabek')
    const [lon, lat] = point.map(n => Number(n.toFixed(6)))
    const name = cleanLabel(label)
    url.searchParams.append('p', [lat, lon, ...(name ? [name] : [])].join(','))
  }
  return url.href
}

export function decodeShareUrl(search: string): SharedView | undefined {
  if (search.length > 4096 || /%(?![0-9a-f]{2})/i.test(search)) return
  const params = new URLSearchParams(search)
  const mode = params.get('m')
  if ((mode !== 'rel' && mode !== 'tj') || params.getAll('m').length !== 1) return
  const pins: SharedPin[] = []
  for (const raw of params.getAll('p').slice(0, slots.length)) {
    const parts = /^(-?\d{1,2}(?:\.\d{1,12})?),(\d{1,3}(?:\.\d{1,12})?)(?:,([\s\S]*))?$/.exec(raw)
    if (!parts || raw.includes('\uFFFD')) continue
    const point = [Number(parts[2]), Number(parts[1])]
    if (inArea(point)) pins.push({ point, label: cleanLabel(parts[3] ?? '') })
  }
  if (!pins.length) return
  const filters = mode === 'rel' && params.get('f')?.split(',')
  return filters ? { mode, pins, filters } : { mode, pins }
}
