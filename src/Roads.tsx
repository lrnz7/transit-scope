import { useEffect, useState } from 'react'
import L from 'leaflet'
import { arterialLines, type Road } from './lib/scoring'
import { gateLabel, validGate, type Gate } from './lib/saw'

type Corridor = GeoJSON.Feature<GeoJSON.LineString, { name: string | null; ref: string | null }>
type Files = {
  'toll-gates': Gate
  'arterial-roads': Road
  'toll-roads': Corridor
  'toll-road-links': Corridor
}

export function useRoadData<K extends keyof Files>(file: K, enabled: boolean) {
  const [state, setState] = useState<
    { status: 'idle' | 'loading' | 'error' } | { status: 'ready'; data: Files[K][] }
  >({ status: 'idle' })
  const [attempt, retry] = useState(0)
  const ready = state.status === 'ready'
  const available = import.meta.env.ROAD_FILES.includes(file)
  useEffect(() => {
    if (!enabled || !available || ready) return
    const controller = new AbortController()
    const { signal } = controller
    setState({ status: 'loading' })
    const timer = window.setTimeout(() => {
      controller.abort()
      setState({ status: 'error' })
    }, 15000)
    fetch('/data/' + file + '.geojson', { signal })
      .then((response) => {
        if (!response.ok) throw new Error(file)
        return response.json()
      })
      .then((collection) => {
        if (signal.aborted) return
        const features = collection.features
        if (collection.type !== 'FeatureCollection' || !Array.isArray(features) || !features.length)
          throw new Error(file)
        if (file === 'toll-gates' && !features.every(validGate)) throw new Error(file)
        if (file === 'toll-roads' || file === 'toll-road-links') {
          if (!features.every(f => f?.geometry?.type === 'LineString' && f.properties &&
            Array.isArray(f.geometry.coordinates) && f.geometry.coordinates.length >= 2 &&
            f.geometry.coordinates.every((p: unknown) => Array.isArray(p) && p.length === 2 &&
              p.every(Number.isFinite)))) throw new Error(file)
        }
        if (file === 'arterial-roads') {
          const segments = arterialLines(features)
          if (!segments.length || !segments.every(line => Array.isArray(line) && line.length >= 2 &&
              line.every(pt => Array.isArray(pt) && pt.length === 2 && pt.every(Number.isFinite)) &&
              line.some(([x, y]) => x !== line[0][0] || y !== line[0][1]))) throw new Error(file)
        }
        setState({ status: 'ready', data: features })
      })
      .catch(() => {
        if (!signal.aborted) setState({ status: 'error' })
      })
      .finally(() => clearTimeout(timer))
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [enabled, available, file, ready, attempt])
  const status = !available ? 'error' : !enabled && !ready ? 'idle' : state.status
  return {
    status,
    data: state.status === 'ready' ? state.data : status === 'error' ? null : undefined,
    retry: available ? () => retry(n => n + 1) : undefined,
  }
}

export type RoadLayers = {
  tollOnly: boolean
  gates?: Gate[] | null
  roads?: Road[] | null
  motorway?: Corridor[] | null
  ramps?: Corridor[] | null
}

type Hit = { current: ((e: L.LeafletMouseEvent) => boolean) | null }

function tollStroke(map: L.Map, pane: string, order: string, data: Corridor[], style: L.PathOptions) {
  const element = map.getPane(pane) ?? map.createPane(pane)
  element.style.zIndex = order
  element.style.pointerEvents = 'none'
  const renderer = L.canvas({ pane }).addTo(map)
  const options = { pane, renderer, interactive: false, smoothFactor: 0.3, style }
  const layer = L.geoJSON(data, options).addTo(map)
  return {
    layer,
    remove() {
      layer.remove()
      renderer.remove()
    },
  }
}

function showCorridor(map: L.Map, lines: L.Polyline[], popup: L.Popup, e: L.LeafletMouseEvent) {
  if (map.getZoom() < 13) return false
  let best = 6
  const bounds = map.getBounds()
  let match: Corridor | undefined
  for (const line of lines) {
    if (!bounds.intersects(line.getBounds())) continue
    const point = line.closestLayerPoint(e.layerPoint)
    if (point && point.distanceTo(e.layerPoint) < best) {
      best = point.distanceTo(e.layerPoint)
      match = line.feature as Corridor
    }
  }
  if (!match) return false
  const { name, ref } = match.properties
  const content = document.createElement('div')
  const title = document.createElement('strong')
  title.textContent = name || ref || 'Jalur tol'
  content.append(title, ' · Beroperasi', document.createElement('br'),
    'Skor SAW memakai jarak ke titik Akses masuk tol.')
  popup.setLatLng(e.latlng).setContent(content).openOn(map)
  return true
}

export function RoadLayer({
  map, gates, roads, motorway, ramps, hit, zoom, tollOnly,
}: RoadLayers & { map: L.Map; hit: Hit; zoom: number }) {
  const detailed = zoom >= 13
  const overview = zoom <= 10
  const weight = detailed ? (tollOnly ? 5 : 4.6) : overview ? (tollOnly ? 2.4 : 1.8) : (tollOnly ? 3 : 2.4)
  const opacity = tollOnly ? 0.92 : detailed ? 0.86 : 0.72

  useEffect(() => {
    if (!motorway) return
    const casing = tollStroke(map, 'toll-main-casing', '391', motorway, {
      color: '#ffffff', weight: weight + (overview ? 1.6 : 2),
    })
    const main = tollStroke(map, 'toll-main-fill', '392', motorway, { color: '#66615b', weight, opacity })
    const median = detailed && tollStroke(map, 'toll-main-median', '393', motorway, {
      color: '#ffffff', weight: 1,
    })
    const lines = main.layer.getLayers() as L.Polyline[]
    const popup = L.popup()
    const close = () => popup.remove()
    map.on('zoomstart', close)
    hit.current = e => showCorridor(map, lines, popup, e)
    return () => {
      map.off('zoomstart', close)
      close()
      hit.current = null
      main.remove()
      casing.remove()
      if (median) median.remove()
    }
  }, [map, motorway, hit, detailed, overview, weight, opacity])
  useEffect(() => {
    if (!ramps || !detailed) return
    const links = tollStroke(map, 'toll-links', '390', ramps, { color: '#78716c', weight: 1.7 })
    return links.remove
  }, [map, ramps, detailed])
  useEffect(() => {
    if (!roads) return
    const layer = L.geoJSON(roads, {
      interactive: false,
      style: { weight: 2, color: '#805525', opacity: 0.72 },
    }).addTo(map)
    layer.bringToBack()
    return () => {
      layer.remove()
    }
  }, [map, roads])
  useEffect(() => {
    if (!gates) return
    const group = L.layerGroup().addTo(map)
    for (const gate of gates) {
      const name = document.createElement('span')
      name.textContent = gateLabel(gate.properties.name, gate.properties.highway_name)
      const [lon, lat] = gate.geometry.coordinates
      L.circleMarker([lat, lon], {
        radius: 6,
        color: '#fff',
        weight: 2,
        fillColor: '#334EAC',
        fillOpacity: 1,
      })
        .bindTooltip(name)
        .addTo(group)
    }
    return () => {
      group.remove()
    }
  }, [map, gates])
  return null
}
