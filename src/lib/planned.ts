import type { Feature, LineString, Point } from 'geojson'

export const planModes = [
  { id: 'krl', label: 'KRL', dash: '12 4 2 4', weight: 3, lines: ['B','C','R','T','TP','J','LT','LB'] },
  { id: 'mrt', label: 'MRT', dash: '10 5', weight: 4, lines: ['M','TB','L','BA'] },
  { id: 'lrt', label: 'LRT', dash: '5 4', weight: 3, lines: ['BK','CB','S','DC','DT','BE','PT','TC','BG'] },
  { id: 'local', label: 'KA Lokal/Trem', dash: '2 4', weight: 2.5, lines: ['LM','LW','PG','LJ','LL','BT'] },
] as const

type Mode = typeof planModes[number]
export type PlanFilters = {
  tier1: boolean
  tier2: boolean
  tier3: boolean
  partial: boolean
  modes: Record<Mode['id'], boolean>
}

const byLine = new Map<string, Mode>()
for (const mode of planModes) for (const code of mode.lines) byLine.set(code, mode)

export function planMode(code: string) {
  const mode = byLine.get(code)
  if (!mode) throw new Error('Kode lin JUTPI tidak dikenal: ' + code)
  return mode
}

export function lineStyle(code: string) {
  const { dash, weight } = planMode(code)
  return { dashArray: code === 'LB' ? '8 4 2 4' : dash, weight }
}

const routes: Record<Mode['lines'][number], string> = {
  B: 'Jakarta Kota–Bogor', C: 'Jatinegara–Manggarai–Cikarang', R: 'Tanah Abang–Rangkasbitung',
  T: 'Duri–Cadas', TP: 'Jakarta Kota–Tanjung Priok', J: 'Jatinegara–Tanjung Priok',
  LT: 'Lingkar Timur', LB: 'Lingkar Barat',
  M: 'Pondok Cabe–Ancol Marina', TB: 'Balaraja–Cikarang', L: 'Lingkar Luar', BA: 'Bandara–Citayam',
  BK: 'Dukuh Atas–Cibatu', CB: 'Dukuh Atas–Baranangsiang', S: 'Sirkular',
  DC: 'Depok–Cileungsi', DT: 'Depok–Tangerang', BE: 'Bekasi–Bantar Gebang',
  PT: 'Pulo Gebang–Tangerang', TC: 'Tangerang–Ciputat', BG: 'Lingkar Bogor',
  LM: 'Merak', LW: 'Walahar', PG: 'Pangrango', LJ: 'Jonggol', LL: 'Leuwiliang', BT: 'Bogor',
}

export function lineTitle(code: string) {
  const mode = planMode(code)
  const label = mode.id === 'local' ? (code === 'BT' ? 'Trem' : 'KA Lokal') : mode.label
  return [label, code, routes[code as keyof typeof routes]].join(' · ')
}
export type Proposal = Feature<LineString | Point, {
  key: string
  line: string
  hex: string
  source: string
  source_type: 'osm_verified' | 'existing_corridor' | 'indicative_pdf'
  verified: boolean
  tier: 1 | 2 | 3 | null
  defaultOff: boolean
  needsCheck: boolean
  flags: string[]
  notes: string[]
  stops: { id: string; nama: string; kode_pdf: string; simpul: string }[]
}>

export function visibleProposal({properties:p,geometry}: Proposal, filters: PlanFilters) {
  if (!filters.modes[planMode(p.line).id]) return false
  if (p.line === 'BT' && geometry.type !== 'Point') return false
  if (p.defaultOff && !filters.partial) return false
  if (geometry.type === 'LineString' && (p.source_type === 'existing_corridor' || p.line === 'J')) return false
  if (p.tier === null) return p.defaultOff
  const key = `tier${p.tier}` as const
  return filters[key]
}

export async function loadPlanned(signal: AbortSignal): Promise<Proposal[]> {
  const response = await fetch('/data/jutpi3.geojson', { signal })
  if (!response.ok) throw new Error('JUTPI 3')
  const {features} = await response.json()
  if (!Array.isArray(features) || !features.length ||
      features.some(f => !f.properties?.stops?.length || !f.geometry || !byLine.has(f.properties.line)))
    throw new Error('GeoJSON JUTPI 3 tidak valid')
  return features
}
