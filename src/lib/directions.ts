import type { Position } from 'geojson'

export function directions([lon, lat]: Position, [x, y]: Position, mode?: 'walking' | 'driving') {
  return `https://www.google.com/maps/dir/?api=1&origin=${lat},${lon}&destination=${y},${x}` +
    (mode ? '&travelmode=' + mode : '')
}
