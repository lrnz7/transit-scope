import { inArea } from './lib/coverage'
import { metersText } from './lib/distance'
import { useLayoutEffect } from 'react'
import L from 'leaflet'
import type { Network } from './lib/network'
import { analyze } from './lib/scoring'
import { paintStation, radiusMeters } from './lib/hotspot'

type Props = { map: L.Map; network: Network; enabled: boolean }

export function Hotspot({ map, network, enabled }: Props) {
  useLayoutEffect(() => {
    if (!enabled) return
    const pane = map.getPane('hotspot') ?? map.createPane('hotspot')
    const canvas = L.DomUtil.create('canvas', 'leaflet-zoom-hide', pane)
    const ctx = canvas.getContext('2d')!
    const { stations, modes } = network
    const scores = new Map<string, number>()
    const tip = L.tooltip({ className: 'hotspot-tooltip' })
    const label = document.createElement('span')
    let painted: L.Bounds | undefined
    let zoom = -1

    function updateOpacity() {
      const progress = Math.min(1, Math.max(0, (map.getZoom() - 12) / 3))
      pane.style.opacity = String(0.42 - 0.18 * progress)
    }

    function draw() {
      const viewport = map.getPixelBounds()
      if (painted && zoom === map.getZoom() && painted.contains(viewport)) {
        L.DomUtil.setPosition(canvas, painted.min!.subtract(map.getPixelOrigin()))
        return
      }
      zoom = map.getZoom()
      const padding = 96
      const start = viewport.min!.subtract([padding, padding])
      painted = L.bounds(start, viewport.max!.add([padding, padding]))
      const { x: width, y: height } = painted.getSize()
      const origin = start.subtract(map.getPixelOrigin())
      L.DomUtil.setPosition(canvas, origin)
      // Smooth gradients need fewer samples than the labels and routes above them.
      canvas.style.width = width + 'px'
      canvas.style.height = height + 'px'
      canvas.width = Math.ceil(width / 4)
      canvas.height = Math.ceil(height / 4)
      ctx.scale(canvas.width / width, canvas.height / height)
      const center = map.project(map.getCenter())
      const metersPerPixel = map.distance(map.getCenter(), map.unproject(center.add([100, 0]))) / 100
      const radius = radiusMeters / metersPerPixel
      for (const station of stations) {
        const [lng, lat] = station.geometry.coordinates
        const { x, y } = map.latLngToLayerPoint([lat, lng]).subtract(origin)
        if (x < -radius || x > width + radius || y < -radius || y > height + radius) continue
        const id = station.properties.id
        const score = scores.get(id) ?? analyze([lng, lat], stations, modes).score
        scores.set(id, score)
        paintStation(ctx, x, y, radius, score)
      }
    }

    function hide() {
      tip.remove()
    }

    function hover({ latlng, originalEvent }: L.LeafletMouseEvent) {
      if (originalEvent.buttons || map.getContainer().querySelector('.bus-tooltip, .leaflet-popup'))
        return hide()
      if (!inArea([latlng.lng, latlng.lat])) return hide()
      const { score, nearest: [first] } = analyze([latlng.lng, latlng.lat], stations, modes)
      if (!score) return hide()
      label.textContent = `Skor ${score}/100 (semua moda rel) · Stasiun terdekat: ${first.station.properties.name} (${metersText(first.meters)} garis lurus)`
      tip.setLatLng(latlng).setContent(label).addTo(map)
    }

    updateOpacity()
    draw()
    const events = {
      zoom: updateOpacity,
      moveend: draw, resize: draw, movestart: hide, mousemove: hover, mouseout: hide, click: hide,
      tooltipopen: (e: L.TooltipEvent) => {
        if (e.tooltip !== tip) hide()
      },
    }
    map.on(events)
    return () => {
      map.off(events)
      hide()
      canvas.remove()
    }
  }, [map, enabled, network])
  return null
}
