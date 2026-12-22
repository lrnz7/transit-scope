import { useEffect, useState } from 'react'
import L from 'leaflet'
import { cellAt, opacity, type Grid } from './lib/hotspot'
import type { Network } from './lib/network'

type Props = { map: L.Map; network: Network; enabled: boolean }

export function Hotspot({ map, network, enabled }: Props) {
  const [grid, setGrid] = useState<Grid>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!enabled || grid) return
    setFailed(false)
    const worker = new Worker(new URL('./hotspot.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }: MessageEvent<Grid>) => setGrid(data)
    worker.onerror = () => {
      setFailed(true)
      worker.terminate()
    }
    worker.postMessage({ stations: network.stations, modes: network.modes })
    return () => worker.terminate()
  }, [enabled, network, grid])

  useEffect(() => {
    if (!enabled || !grid) return
    if (!map.getPane('hotspot')) map.createPane('hotspot')
    const renderer = L.canvas({ pane: 'hotspot' }).addTo(map)
    const polygons = new Map<Grid[number], L.Polygon>()
    const tip = L.tooltip({ className: 'hotspot-tooltip' })
    const label = document.createElement('span')
    const cells = grid
    let current: Grid[number] | undefined

    function hide() {
      current = undefined
      tip.remove()
    }

    function draw() {
      const bounds = map.getBounds().pad(0.25)
      for (const cell of cells) {
        const { geometry, score, bbox: [w, s, e, n] } = cell
        if (w > bounds.getEast() || e < bounds.getWest() || s > bounds.getNorth() || n < bounds.getSouth()) {
          polygons.get(cell)?.remove()
          polygons.delete(cell)
          continue
        }
        if (polygons.has(cell)) continue
        const polygon = L.polygon(L.GeoJSON.coordsToLatLngs(geometry.coordinates[0]), {
          renderer, interactive: false, stroke: false, fillColor: '#334EAC', fillOpacity: opacity(score),
        }).addTo(map)
        polygons.set(cell, polygon)
      }
    }

    function hover({ latlng, originalEvent }: L.LeafletMouseEvent) {
      if (originalEvent.buttons || map.getContainer().querySelector('.bus-tooltip, .leaflet-popup'))
        return hide()
      const cell = cellAt(polygons.keys(), [latlng.lng, latlng.lat])
      if (!cell) return hide()
      tip.setLatLng(latlng)
      if (cell === current) return
      current = cell
      label.textContent = `Skor ${cell.score}/100 · Stasiun terdekat: ${cell.name} (${cell.meters} m)`
      tip.setContent(label).addTo(map)
    }

    draw()
    const events = {
      moveend: draw,
      movestart: hide,
      mousemove: hover,
      mouseout: hide,
      click: hide,
      tooltipopen: (e: L.TooltipEvent) => {
        if (e.tooltip !== tip) hide()
      },
    }
    map.on(events)
    return () => {
      map.off(events)
      hide()
      polygons.forEach(polygon => polygon.remove())
      renderer.remove()
    }
  }, [map, enabled, grid])

  if (!enabled || grid) return null
  return (
    <span role="status">
      {failed ? 'Hotspot gagal. Matikan lalu aktifkan kembali.' : 'Menghitung skor akses…'}
    </span>
  )
}
