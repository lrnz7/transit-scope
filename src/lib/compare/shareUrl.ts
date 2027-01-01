import { inArea, rejectionMessage, requireCoverage } from '../coverage.ts'
import type { Position } from 'geojson'
import { slots } from '../saw.ts'

export { inArea }
export const labelLimit = 24
export type Mode = 'rel' | 'tj' | 'tol' | 'gabungan'
export type SharedPin = { point: Position; label: string }
export type SharedView = { mode: Mode; pins: SharedPin[]; filters?: string[]; w?: 'direct' | 'network'; percent?: number }

export function cleanLabel(value: string, editing = false) {
  const text = value.normalize('NFC').replace(/[\p{Cc}\p{Cf}\p{Cs}\s]+/gu, ' ').trimStart()
  const short = [...text].slice(0, labelLimit).join('')
  return editing ? short : short.trimEnd()
}

export function encodeShareUrl(base: string, { mode, pins, filters, w, percent }: SharedView) {
  requireCoverage(pins)
  const url = new URL(base)
  url.hash = ''
  url.search = '?m=' + mode
  if (mode === 'tj' && (w === 'direct' || w === 'network')) url.searchParams.set('w', w)
  if (mode === 'gabungan') url.searchParams.set('t', String(percent ?? 50))
  if ((mode === 'rel' || mode === 'gabungan') && filters?.length) url.searchParams.set('f', filters.join(','))
  for (const { point, label } of pins.slice(0, slots.length)) {
    const [lon, lat] = point
    const name = cleanLabel(label)
    url.searchParams.append('p', [lat, lon, ...(name ? [name] : [])].join(','))
  }
  return url.href
}

export function decodeShareUrl(search: string, onOutside?: (message: string) => void): SharedView | undefined {
  if (search.length > 4096 || /%(?![0-9a-f]{2})/i.test(search)) return
  const params = new URLSearchParams(search)
  const mode = params.get('m')
  if ((mode !== 'rel' && mode !== 'tj' && mode !== 'tol' && mode !== 'gabungan') || params.getAll('m').length !== 1) return
  const pins: SharedPin[] = []
  for (const raw of params.getAll('p').slice(0, slots.length)) {
    const parts = /^(-?\d{1,2}(?:\.\d{1,16})?),(\d{1,3}(?:\.\d{1,16})?)(?:,([\s\S]*))?$/.exec(raw)
    if (!parts || raw.includes('\uFFFD')) continue
    const point = [Number(parts[2]), Number(parts[1])]
    const message = rejectionMessage(point)
    if (message) {
      onOutside?.(message)
      return
    }
    pins.push({ point, label: cleanLabel(parts[3] ?? '') })
  }
  if (!pins.length) return
  const methods = params.getAll('w')
  const w = methods[0]
  if (mode === 'tj' && methods.length === 1 && (w === 'direct' || w === 'network'))
    return { mode, pins, w }
  const filters = (mode === 'rel' || mode === 'gabungan') && params.get('f')?.split(',')
  if (mode === 'gabungan') {
    const t = params.getAll('t')
    const percent = t.length === 1 && /^(100|[0-9]{1,2})$/.test(t[0]) ? Number(t[0]) : 50
    return { mode, pins, percent, ...(filters && { filters }) }
  }
  return filters ? { mode, pins, filters } : { mode, pins }
}
