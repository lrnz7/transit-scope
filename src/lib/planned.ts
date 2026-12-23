import type { Feature, LineString, Point } from 'geojson'

export type PlanFilters = { tier1: boolean; partial: boolean }
export type Proposal = Feature<LineString | Point, {
  key: string
  line: string
  hex: string
  source: string
  source_type: 'osm_verified' | 'existing_corridor' | 'indicative_pdf'
  verified: boolean
  tier: number | null
  defaultOff: boolean
  needsCheck: boolean
  flags: string[]
  notes: string[]
  stops: { id: string; nama: string; kode_pdf: string; simpul: string }[]
}>

export function visibleProposal({properties:p,geometry}: Proposal, filters: PlanFilters) {
  if (p.line === 'BT' && geometry.type !== 'Point') return false
  if (p.defaultOff && !filters.partial) return false
  return p.tier === 1 ? filters.tier1 : p.tier === null && p.defaultOff
}

export async function loadPlanned(signal: AbortSignal): Promise<Proposal[]> {
  const response = await fetch('/data/jutpi3-tier1.geojson', { signal })
  if (!response.ok) throw new Error('JUTPI 3')
  const {features} = await response.json()
  if (!Array.isArray(features) || !features.length ||
      features.some(f => !f.properties?.stops?.length || !f.geometry))
    throw new Error('GeoJSON JUTPI 3 tidak valid')
  return features
}
