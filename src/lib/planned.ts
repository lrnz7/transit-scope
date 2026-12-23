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

export function changePlan(focus: boolean, saved: PlanFilters | null, next: PlanFilters | null) {
  if (focus && next) return { focus: false, planned: saved ?? next }
  return { focus, planned: next }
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

export type PlanState =
  | { status: 'loading' | 'error'; visibleCount: 0 }
  | { status: 'ready'; visibleCount: number; items: Proposal[]; open: (key: string) => void }

const text = (value: unknown) => typeof value === 'string' && value.trim().length > 0
const texts = (value: unknown) => Array.isArray(value) && value.every(text)
function position(value: unknown) {
  return Array.isArray(value) && value.length === 2 && value.every(Number.isFinite) &&
    value[0] >= 105 && value[0] <= 108 && value[1] >= -8 && value[1] <= -5
}

function validProposal(f: Proposal) {
  if (f?.type !== 'Feature' || !f.geometry || !f.properties) return false
  const {geometry:g, properties:p} = f
  if (g.type === 'Point') {
    if (!position(g.coordinates)) return false
  } else if (g.type !== 'LineString' || p.line === 'BT' || !Array.isArray(g.coordinates) ||
    g.coordinates.length < 2 || !g.coordinates.every(position)) return false
  return byLine.has(p.line) && [1,2,3,null].includes(p.tier) &&
    typeof p.hex === 'string' && /^#[0-9a-f]{6}$/i.test(p.hex) &&
    text(p.source) && ['existing_corridor','indicative_pdf','osm_verified'].includes(p.source_type) &&
    [p.verified,p.defaultOff,p.needsCheck].every(v => typeof v === 'boolean') &&
    texts(p.flags) && texts(p.notes) && Array.isArray(p.stops) &&
    p.stops.length === (g.type === 'Point' ? 1 : 2) &&
    p.stops.every(s => s && [s.id,s.kode_pdf,s.simpul,s.nama].every(text) &&
      s.id.startsWith(p.line + '-')) &&
    p.key === p.stops.map(s => s.id).join('>')
}

export async function loadPlanned(signal: AbortSignal): Promise<Proposal[]> {
  const response = await fetch('/data/jutpi3.geojson', { signal })
  if (!response.ok) throw new Error('JUTPI 3')
  const collection = await response.json()
  const features: Proposal[] = collection?.features
  if (collection?.type !== 'FeatureCollection' || !Array.isArray(features) || !features.length ||
      !features.every(validProposal) || new Set(features.map(f => f.properties.key)).size !== features.length)
    throw new Error('GeoJSON JUTPI 3 tidak valid')
  return features
}
