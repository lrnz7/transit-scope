import { createContext, useContext } from 'react'
import type { Position } from 'geojson'
import type { AdminRegion } from './lib/adminBoundaries'
import { pinCoordinates } from './lib/pinCoordinates'

type Locations = {
  regions: (string | undefined)[]
  districts: (AdminRegion | null | undefined)[]
  highlighted?: number
  toggle: (region: AdminRegion, trigger: HTMLButtonElement) => void
  lookupFailed: boolean
  retry: () => void
}

export const PinLocations = createContext<Locations | null>(null)

export function RegionRetry() {
  const locations = useContext(PinLocations)
  return locations?.lookupFailed
    ? <button className="region-retry" onClick={locations.retry}>Coba lagi</button>
    : null
}

function RegionChip({ index }: { index: number }) {
  const locations = useContext(PinLocations)
  const region = locations?.districts[index]
  const text = locations?.regions[index] ?? (locations?.lookupFailed ? 'Wilayah belum termuat' : 'Memuat wilayah…')
  if (!locations || !region) return text
  return (
    <button type="button" className="region-chip" aria-pressed={locations.highlighted === region.osm_id}
      onClick={event => locations.toggle(region, event.currentTarget)}>
      {text}
    </button>
  )
}

export function PeekRegion() {
  return (
    <div className="peek-region" aria-live="polite">
      <RegionChip index={0} />
      <RegionRetry />
    </div>
  )
}

export function PinLocation({ point, index, paired = false }: { point: Position; index: number; paired?: boolean }) {
  return (
    <span className="pin-location" id={'location-' + index}>
      {pinCoordinates(point)}
      <span className="pin-region" aria-live="polite">
        <RegionChip index={index} />
      </span>
      {!paired && <RegionRetry />}
    </span>
  )
}
