import type { FeatureCollection, Point } from 'geojson'

type Tier = 'brt' | 'non_brt' | 'transjabodetabek'

interface Stop {
  stop_id: string
  stop_name: string
  cluster_id: string
  facility_verified_brt: boolean
  boardable_routes: string[]
  boardable_tiers: Tier[]
}

interface Candidate extends Stop {
  distanceM: number
  weight: number
  points: number
}

export interface TjResult {
  estimate_mode: 'euclidean' | 'hybrid'
  total: number
  distanceScore: number
  diversityScore: number
  transitScore: number
  winner: Candidate | null
  nearestStops: Candidate[]
  diversity: Record<Tier, number>
  brt_main_corridors: string[]
  transit: {
    cluster_id: string
    points: number
    distanceM: number
    brt_main_corridors: string[]
    boardable_tiers: Tier[]
  } | null
}

export type BonusZone = (id: string, radius: 800 | 1000, point: [number, number]) => boolean | undefined

export interface TjIndex {
  stopsSha256?: Promise<string | undefined>
  clusters: Map<string, {
    id: string
    verified: boolean
    stops: { lat: number; lon: number; properties: Stop & { needs_review: boolean } }[]
  }>
  score(lat: number, lon: number, options?: { nonBrtWeight?: number; maxDistanceM?: number; bonusZone?: BonusZone }): TjResult
}

export function indexTjStops(data: FeatureCollection<Point>): TjIndex
