import L from 'leaflet'
import type { Position } from 'geojson'
import type { TjIndex, TjResult } from '../tj-scoring.js'
import type { WalkingIndex } from './isochrones'
import type { NearestGates } from './saw'
import type { Report } from './scoring'
import { tjConnections, tjRadiusM } from './tj'
import type { NearbyZones } from './tjIsochrones'

const colors = ['#2568ed', '#ed6710', '#087461', '#8046a0', '#805525']
const zIndex = { walking: 390, tjZones: 390, pinRadius: 390, pinAccess: 460, tjAccess: 460 }
type Pane = keyof typeof zIndex
type Shape = L.Path | L.GeoJSON
type PinGroup = {
  group: L.LayerGroup
  point: Position
  paths: Map<string | object, Shape>
}

export interface PinLayerProps {
  reports: ((Report & { id: number }) | null)[]
  active: number
  modes: string[]
  nearest: NearestGates
  allZones: boolean
  walking?: WalkingIndex | null
  tjIndex?: TjIndex | null
  tjResults: (TjResult | null)[] | null
  nearbyTj?: (NearbyZones | undefined)[]
}

// Lines and labels must use the same platform, even when several share a parent.
export function tjLinks(index: TjIndex, result: TjResult, slot: number) {
  return tjConnections(result).flatMap(link => {
    const platform = index.clusters.get(link.stop.cluster_id)?.stops
      .find(s => s.properties.stop_id === link.stop.stop_id)
    if (!platform) return []
    const end = L.latLng(platform.lat, platform.lon)
    const color = link.outside ? '#788394' : colors[slot]
    return [{ ...link, end, color }]
  })
}

type Target = ReturnType<typeof tjLinks>[number] & { slot: number; line: L.Polyline }

export function createPinLayers(map: L.Map) {
  const layerGroupByPinId = new Map<number, PinGroup>()
  const renderers = new Map<Pane, L.Canvas>()

  function canvas(pane: Pane) {
    let renderer = renderers.get(pane)
    if (!renderer) {
      const element = map.getPane(pane) ?? map.createPane(pane)
      element.style.zIndex = String(zIndex[pane])
      element.style.pointerEvents = 'none'
      renderer = L.canvas({ pane })
      renderers.set(pane, renderer)
    }
    return renderer
  }

  function prune(ids: Set<number>, panes: Set<Pane>) {
    for (const [id, { group }] of layerGroupByPinId) {
      if (ids.has(id)) continue
      group.clearLayers().remove()
      layerGroupByPinId.delete(id)
    }
    for (const [pane, renderer] of renderers) {
      if (panes.has(pane)) continue
      renderer.remove()
      renderers.delete(pane)
    }
  }

  function update({ reports, active, modes, nearest, walking, allZones, tjIndex, tjResults, nearbyTj }: PinLayerProps) {
    const ids = new Set<number>()
    const panes = new Set<Pane>()
    const targets: Target[] = []
    const order = [...reports.keys()].filter(i => reports[i])
      .sort((a, b) => Number(a === active) - Number(b === active))
    const zoneSlot = reports[active] ? active : order[0]

    for (const slot of order) {
      const pin = reports[slot]!
      const result = tjResults?.[slot]
      const gates = nearest[slot]
      if (!modes.length && !result && !gates?.length) continue
      ids.add(pin.id)
      const entry = layerGroupByPinId.get(pin.id) ?? {
        group: L.layerGroup().addTo(map), point: pin.point, paths: new Map<string | object, Shape>(),
      }
      layerGroupByPinId.set(pin.id, entry)
      if (entry.point !== pin.point) {
        entry.group.clearLayers()
        entry.paths.clear()
        entry.point = pin.point
      }
      const center = L.latLng(pin.point[1], pin.point[0])
      const color = colors[slot]
      const on = slot === active
      const showZones = allZones || slot === zoneSlot
      const next = new Map<string | object, Shape>()

      // Keep geometry on focus changes. Stations and walking polygons have stable object identities.
      function draw(key: string | object, pane: Pane, make: () => Shape, style: L.PathOptions) {
        panes.add(pane)
        const shape = entry.paths.get(key) ?? make()
        shape.setStyle({ ...style, pane, renderer: canvas(pane), interactive: false })
        if (!entry.group.hasLayer(shape)) entry.group.addLayer(shape)
        if (on) shape.bringToFront()
        next.set(key, shape)
        return shape
      }

      const zoneStyle = {
        color: order.length > 1 ? color : '#087461', weight: on ? 1.35 : 0.85,
        opacity: on ? 0.65 : 0.35, fillOpacity: on ? 0.08 : 0.025,
      }
      if (modes.length) {
        if (showZones && !walking) pin.buffers.forEach((buffer, i) => {
          draw('radius-' + i, 'pinRadius', () => L.geoJSON(buffer), {
            color, opacity: (0.83 - i * 0.12) * (on ? 1 : 0.58), weight: on ? 1.8 : 1,
            fillOpacity: [0.11, 0.08, 0.06][i] * (on ? 1 : 0.35),
            dashArray: i === 2 ? '6 5' : undefined,
          })
        })
        for (const { station } of pin.nearest) {
          if (showZones && walking) {
            for (const zone of walking.rings(station.properties.id))
              draw(zone, 'walking', () => L.geoJSON(zone), zoneStyle)
          }
          const [lon, lat] = station.geometry.coordinates
          const line = () => L.polyline([center, [lat, lon]])
          draw('casing-' + station.properties.id, 'pinAccess', line, {
            color: '#fff', weight: on ? 4.5 : 3, opacity: on ? 1 : 0.65,
          })
          draw(station, 'pinAccess', line, {
            color, weight: on ? 2.6 : 1.6, opacity: on ? 1 : 0.65, dashArray: '5 6',
          })
        }
      }
      for (const { coordinates } of gates ?? []) {
        const end = L.latLng(coordinates[1], coordinates[0])
        const style = { color, weight: on ? 2 : 1.25, opacity: on ? 1 : 0.55 }
        draw(coordinates, 'pinAccess', () => L.polyline([center, end]), { ...style, dashArray: '4 5' })
        draw('gate-' + coordinates, 'pinAccess', () => L.circleMarker(end, { radius: 10 }), {
          ...style, fillOpacity: on ? 0.12 : 0.04,
        })
      }
      if (tjIndex && result) {
        if (showZones) {
          draw('tj-radius', 'tjAccess', () => L.circle(center, { radius: tjRadiusM }), {
            color, weight: on ? 1.6 : 1, opacity: on ? 0.75 : 0.45, fillOpacity: on ? 0.045 : 0.02,
          })
          for (const { rings } of nearbyTj?.[slot] ?? []) {
            for (const zone of rings.values()) draw(zone, 'tjZones', () => L.geoJSON(zone), zoneStyle)
          }
        }
        for (const link of tjLinks(tjIndex, result, slot).reverse()) {
          const { stop, end, solid, outside, color } = link
          const opacity = (outside ? 0.62 : 1) * (on ? 1 : 0.58)
          const line = draw('tj-line-' + stop.stop_id, 'tjAccess', () => L.polyline([center, end]), {
            color, opacity, weight: (solid ? 2.8 : 1.9) * (on ? 1 : 0.7), dashArray: solid ? undefined : '5 6',
          })
          draw('tj-stop-' + stop.stop_id, 'tjAccess', () => L.circleMarker(end, { radius: solid ? 5 : 4 }), {
            color, opacity, weight: on ? 2 : 1.25, fillColor: solid ? color : '#fff', fillOpacity: opacity,
          })
          if (line instanceof L.Polyline) targets.push({ ...link, slot, line })
        }
      }
      for (const [key, shape] of entry.paths) if (!next.has(key)) entry.group.removeLayer(shape)
      entry.paths = next
    }
    prune(ids, panes)
    return targets
  }

  return { update, clear: () => prune(new Set(), new Set()) }
}
