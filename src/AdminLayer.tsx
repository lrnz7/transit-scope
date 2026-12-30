import { useLayoutEffect } from 'react'
import L from 'leaflet'
import { adminLabels } from './lib/adminLabels'
import type { Feature, Position } from 'geojson'
import type { AdminData } from './lib/adminBoundaries'
import { boundaryStyle, boundaryStyles } from './lib/adminStyles'

function canvas(map: L.Map, pane: string, zIndex: number) {
  const element = map.getPane(pane) ?? map.createPane(pane)
  element.style.zIndex = String(zIndex)
  element.style.pointerEvents = 'none'
  return L.canvas({ pane, padding: 0.2 }).addTo(map)
}

export function AdminLayer({ map, data, points, osm }: {
  osm: boolean
  map: L.Map
  data: AdminData
  points: (Position | null)[]
}) {
  useLayoutEffect(() => {
    const pane = 'admin-lines'
    const renderer = canvas(map, pane, 360)
    const casing = osm && L.geoJSON(data.regency_city, {
      pane, interactive: false,
      style: { renderer, color: '#ffffff', weight: 3.8, opacity: map.getZoom() >= 11 ? 0.72 : 0 },
    }).addTo(map)
    const layers = (['regency_city', 'province'] as const).map(level => {
      const line = L.geoJSON(data[level], {
        pane, interactive: false,
        style: { renderer, lineCap: 'butt', ...boundaryStyle(level, map.getZoom()) },
      }).addTo(map)
      return { level, line }
    })
    function restyle() {
      if (casing) casing.setStyle({ opacity: map.getZoom() >= 11 ? 0.72 : 0 })
      for (const { level, line } of layers) line.setStyle(boundaryStyle(level, map.getZoom()))
    }
    map.on('zoomend', restyle)
    return () => {
      map.off('zoomend', restyle)
      if (casing) casing.remove()
      for (const { line } of layers) line.remove()
      renderer.remove()
    }
  }, [map, data, osm])

  useLayoutEffect(() => {
    if (osm) return
    const pane = 'admin-labels'
    const element = map.getPane(pane) ?? map.createPane(pane)
    element.style.zIndex = '365'
    element.style.pointerEvents = 'none'
    const labels = L.layerGroup()
    for (const [, name, lat, lng] of adminLabels) {
      const text = document.createElement('span')
      text.textContent = name
      const icon = L.divIcon({ className: 'admin-label', html: text, iconSize: [0, 0] })
      L.marker([lat, lng], { pane, icon, interactive: false, keyboard: false }).addTo(labels)
    }
    function display() {
      const zoom = map.getZoom()
      if (zoom < 11 || zoom >= 14) {
        labels.remove()
        return
      }
      if (!map.hasLayer(labels)) labels.addTo(map)
      const occupied: DOMRect[] = []
      const spans = Array.from(element.querySelectorAll('span'))
      const rects = spans.map(span => span.getBoundingClientRect())
      spans.forEach((span, i) => {
        const box = rects[i]
        const overlaps = occupied.some(r => box.left < r.right + 8 && box.right > r.left - 8 &&
          box.top < r.bottom + 6 && box.bottom > r.top - 6)
        span.style.visibility = overlaps ? 'hidden' : 'visible'
        if (!overlaps) occupied.push(box)
      })
    }
    display()
    map.on('moveend', display)
    return () => {
      map.off('moveend', display)
      labels.remove()
    }
  }, [map, osm])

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
          fillOpacity: osm ? 0.08 : 0.05, fillRule: 'evenodd' },
      }).addTo(fills)
    }
    return () => {
      fills.remove()
      renderer.remove()
    }
  }, [map, data, points, osm])
  return null
}
