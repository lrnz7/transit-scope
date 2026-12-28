import { viewportFailed } from './tileStatus'
import L from 'leaflet'

const apiKey = import.meta.env.VITE_CARTO_API_KEY?.trim()
export const defaultBase = apiKey ? 'carto' : 'osm'

export const basemaps = {
  carto: {
    maxNativeZoom: 18,
    label: 'Bersih (CARTO)',
    url: apiKey
      ? 'https://basemaps.cartocdn.com/rastertiles/light_all/{z}/{x}/{y}.png?key=' +
        encodeURIComponent(apiKey)
      : null,
  },
  osm: {
    maxNativeZoom: 19,
    label: 'OSM (Standar)',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  },
}
export type Base = keyof typeof basemaps

export function attachBase(map: L.Map, base: Base, unavailable: (failed: boolean) => void) {
  const { url, maxNativeZoom } = basemaps[base]
  const layer = L.tileLayer(url ?? basemaps.osm.url, {
    className: base === 'osm' ? 'osm-tiles' : 'carto-tiles',
    maxNativeZoom: url ? maxNativeZoom : basemaps.osm.maxNativeZoom,
    minZoom: 8,
    maxZoom: 19,
    crossOrigin: 'anonymous',
    updateWhenIdle: true,
    updateWhenZooming: false,
    keepBuffer: 4,
  })
  let missing = false
  const tiles = new Map<HTMLElement, { x: number; y: number; z: number; failed?: boolean }>()
  function check() {
    const zoom = Math.min(Math.round(map.getZoom()), layer.options.maxNativeZoom!)
    const bounds = map.getBounds()
    const start = map.project(bounds.getNorthWest(), zoom).unscaleBy(layer.getTileSize())
    const end = map.project(bounds.getSouthEast(), zoom).unscaleBy(layer.getTileSize())
    const failed = viewportFailed(tiles.values(), zoom, {
      left: start.x, top: start.y, right: end.x, bottom: end.y,
    })
    if (missing !== failed) unavailable(failed)
    missing = failed
  }
  function track({ type, tile, coords }: L.TileEvent) {
    if (type === 'tileunload') tiles.delete(tile)
    else if (type === 'tileloadstart') tiles.set(tile, { x: coords.x, y: coords.y, z: coords.z })
    else {
      const entry = tiles.get(tile)
      if (!entry) return
      entry.failed = type === 'tileerror'
      check()
    }
  }
  layer.on('tileloadstart tileload tileerror tileunload', track as L.LeafletEventHandlerFn)
  layer.addTo(map)
  map.on('moveend resize', check)
  check()

  const retry = () => layer.redraw()
  window.addEventListener('online', retry)
  return () => {
    window.removeEventListener('online', retry)
    map.off('moveend resize', check)
    layer.off('tileloadstart tileload tileerror tileunload', track as L.LeafletEventHandlerFn)
    if (missing) unavailable(false)
    layer.remove()
  }
}
