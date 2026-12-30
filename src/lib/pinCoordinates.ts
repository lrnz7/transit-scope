import type { Position } from 'geojson'

export function pinCoordinates([lon, lat]: Position) {
  return lat.toFixed(5) + ', ' + lon.toFixed(5)
}
