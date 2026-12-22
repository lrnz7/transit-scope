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
  layer.on('load', () => {
    const tiles = layer.getContainer()?.querySelectorAll<HTMLImageElement>('img.leaflet-tile')
    const failed = !!tiles?.length && !Array.from(tiles).some((tile) => tile.naturalWidth > 0)
    if (missing !== failed) unavailable(failed)
    missing = failed
  })
  layer.addTo(map)

  const retry = () => layer.redraw()
  window.addEventListener('online', retry)
  return () => {
    window.removeEventListener('online', retry)
    layer.off('load')
    if (missing) unavailable(false)
    layer.remove()
  }
}
