import { createContext, useContext } from 'react'
import type { Position } from 'geojson'
import { pinCoordinates } from './lib/pinCoordinates'

type Locations = {
  regions: (string | undefined)[]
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

export function PinLocation({ point, index, paired = false }: { point: Position; index: number; paired?: boolean }) {
  const locations = useContext(PinLocations)
  const region = locations?.regions[index]
  return (
    <span className="pin-location" id={'location-' + index}>
      {pinCoordinates(point)}
      <span className="pin-region" aria-live="polite">
        {region ?? (locations?.lookupFailed ? 'Wilayah belum termuat' : 'Memuat wilayah…')}
      </span>
      {!paired && <RegionRetry />}
    </span>
  )
}
