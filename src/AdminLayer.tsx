import { useLayoutEffect } from 'react'
import L from 'leaflet'
import type { Feature, Position } from 'geojson'
import { parseAdminBoundaries, type AdminData } from './lib/adminBoundaries'
import { boundaryStyle, boundaryStyles } from './lib/adminStyles'

export function prepareAdminLayer(input: unknown) {
  return { data: parseAdminBoundaries(input), Layer: AdminLayer }
}

function canvas(map: L.Map, pane: string, zIndex: number) {
  const element = map.getPane(pane) ?? map.createPane(pane)
  element.style.zIndex = String(zIndex)
  element.style.pointerEvents = 'none'
  return L.canvas({ pane, padding: 0.2 }).addTo(map)
}

function AdminLayer({ map, data, points }: {
  map: L.Map
  data: AdminData
  points: (Position | null)[]
}) {
  useLayoutEffect(() => {
    const pane = 'admin-lines'
    const renderer = canvas(map, pane, 360)
    const layers = (['regency_city', 'province'] as const).map(level => {
      const line = L.geoJSON(data[level], {
        pane, interactive: false,
        style: { renderer, lineCap: 'butt', ...boundaryStyle(level, map.getZoom()) },
      }).addTo(map)
      return { level, line }
    })
    function restyle() {
      for (const { level, line } of layers) line.setStyle(boundaryStyle(level, map.getZoom()))
    }
    map.on('zoomend', restyle)
    return () => {
      map.off('zoomend', restyle)
      for (const { line } of layers) line.remove()
      renderer.remove()
    }
  }, [map, data])

  useLayoutEffect(() => {
    const areas = data.tintedAreas(points)
    if (!areas.size) return
    const pane = 'admin-tint'
    const renderer = canvas(map, pane, 355)
    const fills = L.layerGroup().addTo(map)
    for (const [id, geometry] of areas) {
      const feature: Feature = { type: 'Feature', properties: { osm_id: id }, geometry }
      L.geoJSON(feature, {
        pane, interactive: false,
        style: { renderer, stroke: false, fillColor: boundaryStyles.province.color,
          fillOpacity: 0.05, fillRule: 'evenodd' },
      }).addTo(fills)
    }
    return () => {
      fills.remove()
      renderer.remove()
    }
  }, [map, data, points])
  return null
}
