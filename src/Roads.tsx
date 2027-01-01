import { useEffect, useMemo, useRef, useState } from 'react'
import L from 'leaflet'
import gateIcon from './toll-gate.svg'
import manifest from '../scripts/dataset-manifest.json' with { type: 'json' }
import { arterialLines, type Road } from './lib/scoring'
import { gateLabel, validGate, type Gate } from './lib/saw'

type Corridor = GeoJSON.Feature<GeoJSON.LineString, { name: string | null; ref: string | null }>
export const futureStyles = {
  construction: { color: '#a16207', weight: 3, dashArray: '7 4' },
  proposed: { color: '#947348', weight: 2.6, dashArray: '9 7' },
}
export const futureLabels = { construction: 'Konstruksi', proposed: 'Rencana (OSM)' }

export function activeStyles(detailed: boolean, tollOnly: boolean) {
  const weight = tollOnly ? (detailed ? 5.6 : 3.8) : (detailed ? 5.2 : 3.4)
  return {
    casing: { color: '#ffffff', weight: 2 + weight },
    fill: { color: '#48443f', weight },
    median: detailed && { color: '#ffffff', weight: 1 },
  }
}

type FutureRoad = GeoJSON.Feature<GeoJSON.LineString, Corridor['properties'] & {
  status: keyof typeof futureStyles
  osm_source_date: string | null
  check_date?: string
  verification_status: 'osm_only_unverified'
}>

const snapshot = manifest.find(entry => entry.id === 'toll-roads-planned')!.snapshot
export const futureSource = snapshot ? 'Sumber OSM ' + snapshot : 'Tanggal sumber belum tersedia'

type Files = {
  'toll-gates': Gate
  'arterial-roads': Road
  'toll-roads': Corridor
  'toll-roads-planned': FutureRoad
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
        if (file === 'toll-roads' || file === 'toll-road-links' || file === 'toll-roads-planned') {
          if (!features.every(f => f?.geometry?.type === 'LineString' && f.properties &&
            Array.isArray(f.geometry.coordinates) && f.geometry.coordinates.length >= 2 &&
            f.geometry.coordinates.every((p: unknown) => Array.isArray(p) && p.length === 2 &&
              p.every(Number.isFinite)))) throw new Error(file)
        }
        if (file === 'toll-roads-planned' && !features.every(({ properties: p }) =>
          (p.status === 'construction' || p.status === 'proposed') &&
          p.verification_status === 'osm_only_unverified' && p.osm_source_date === snapshot))
          throw new Error(file)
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
  futureRoads?: FutureRoad[] | null
}

type Hit = { current: ((e: L.LeafletMouseEvent) => boolean) | null }

function tollStroke(map: L.Map, pane: string, order: string, data: Corridor[], style: L.GeoJSONOptions['style']) {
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

function corridorAt(map: L.Map, lines: L.Polyline[], e: L.LeafletMouseEvent) {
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
  return match
}

function showCorridor(map: L.Map, lines: L.Polyline[], popup: L.Popup, e: L.LeafletMouseEvent) {
  const match = corridorAt(map, lines, e)
  if (!match) return false
  const { name, ref } = match.properties
  const content = document.createElement('div')
  const title = document.createElement('strong')
  title.textContent = name || ref || 'Jalur tol'
  content.append(title, ' · Beroperasi', document.createElement('br'),
    'Jarak ke akses masuk terdekat menentukan skor tol.')
  popup.setLatLng(e.latlng).setContent(content).openOn(map)
  return true
}

function drawFutureRoads(map: L.Map, data: FutureRoad[], hit: Hit) {
  const stroke = (halo: boolean) => (feature?: GeoJSON.Feature) => {
    const style = futureStyles[(feature as FutureRoad).properties.status]
    return { ...style, lineCap: 'butt' as const,
      ...(halo && { color: '#ffffff', weight: style.weight + 2 }) }
  }
  const casing = tollStroke(map, 'future-casing', '388', data, stroke(true))
  const fill = tollStroke(map, 'future-fill', '389', data, stroke(false))
  const lines = fill.layer.getLayers() as L.Polyline[]
  const popup = L.popup()
  const close = () => popup.remove()
  map.on('zoomstart', close)
  hit.current = event => {
    const match = corridorAt(map, lines, event)
    if (!match) return false
    const p = (match as FutureRoad).properties
    const content = document.createElement('div')
    const title = document.createElement('strong')
    title.textContent = p.name || p.ref || 'Jalur tol'
    content.append(title)
    for (const text of [futureLabels[p.status], futureSource, p.check_date && 'Cek OSM terakhir ' + p.check_date,
      'Belum diverifikasi BPJT', 'Tidak memengaruhi skor']) {
      if (text) content.append(document.createElement('br'), text)
    }
    popup.setLatLng(event.latlng).setContent(content).openOn(map)
    return true
  }
  return () => {
    map.off('zoomstart', close)
    close()
    hit.current = null
    fill.remove()
    casing.remove()
  }
}

const gatePane = 'toll-gates'

class GateCanvas extends L.Canvas {
  declare _drawing: boolean
  declare _ctx: CanvasRenderingContext2D
  icon = new Image()
  size = 8

  _updateCircle(marker: L.CircleMarker & { _point: L.Point }) {
    if (!this._drawing || !this.icon.naturalWidth) return
    const { x, y } = marker._point
    const size = this.size
    this._ctx.drawImage(this.icon, x - size / 2, y - size / 2, size, size)
  }
}

function drawGates(map: L.Map, gates: Gate[]) {
  const pane = map.getPane(gatePane) ?? map.createPane(gatePane)
  pane.style.zIndex = '455'
  const renderer = new GateCanvas({ pane: gatePane, tolerance: matchMedia('(pointer: coarse)').matches ? 12 : 0 })
  const { icon } = renderer
  const group = L.layerGroup().addTo(map)
  const markers = new Map<Gate, L.CircleMarker>()
  const draw = () => {
    const bounds = map.getBounds().pad(0.1)
    const zoom = map.getZoom()
    renderer.size = zoom < 12 ? 8 : zoom < 13 ? 14 : 20
    for (const gate of gates) {
      const [lon, lat] = gate.geometry.coordinates
      let marker = markers.get(gate)
      if (!bounds.contains([lat, lon])) {
        if (marker && group.hasLayer(marker)) group.removeLayer(marker)
        continue
      }
      if (!marker) {
        const { name, highway_name } = gate.properties
        const tooltip = document.createElement('span')
        tooltip.textContent = gateLabel(name, highway_name)
        marker = L.circleMarker([lat, lon], {
          pane: gatePane, renderer, radius: 10, stroke: false, bubblingMouseEvents: true,
        }).bindTooltip(tooltip, { className: 'gate-tooltip', offset: [9, 0] })
        markers.set(gate, marker)
      }
      if (!group.hasLayer(marker)) group.addLayer(marker)
    }
  }
  icon.onload = () => markers.forEach(marker => marker.redraw())
  icon.src = gateIcon
  map.on('moveend', draw)
  draw()
  return () => {
    map.off('moveend', draw)
    icon.onload = null
    group.remove()
    renderer.remove()
  }
}

function visibleLines(map: L.Map, lines: L.Polyline[], pane?: string, order?: string) {
  const group = L.layerGroup().addTo(map)
  let renderer: L.Canvas | undefined
  if (pane && order) {
    const element = map.getPane(pane) ?? map.createPane(pane)
    element.style.zIndex = order
    element.style.pointerEvents = 'none'
    renderer = L.canvas({ pane }).addTo(map)
    for (const line of lines) line.options.renderer = renderer
  }
  let overview = false
  const draw = () => {
    // At regional scale, repeatedly attaching hundreds of paths costs more than projecting them.
    if (overview && map.getZoom() < 12) return
    overview = map.getZoom() < 12
    const bounds = map.getBounds().pad(0.2)
    for (const line of lines) {
      const visible = overview || bounds.intersects(line.getBounds())
      if (visible === group.hasLayer(line)) continue
      if (visible) {
        group.addLayer(line)
        if (!renderer) line.bringToBack()
      } else group.removeLayer(line)
    }
  }
  draw()
  map.on('moveend', draw)
  return () => {
    map.off('moveend', draw)
    group.remove()
    renderer?.remove()
  }
}

// Batch nearby lines into one stroke. Culling uses the full bounds, including segments crossing cells.
function batches(lines: GeoJSON.Position[][], pane: string, style?: L.PolylineOptions) {
  const cells = new Map<string, L.LatLng[][]>()
  for (const line of lines) {
    const [lon, lat] = line[0]
    const key = Math.floor(lon * 20) + ':' + Math.floor(lat * 20)
    let cell = cells.get(key)
    if (!cell) cells.set(key, cell = [])
    cell.push(line.map(([x, y]) => L.latLng(y, x)))
  }
  return Array.from(cells.values(), cell => L.polyline(cell, { pane, interactive: false, ...style }))
}

const coordinates = (line: Corridor) => line.geometry.coordinates

function useDetail(map: L.Map, data: Corridor[] | null | undefined, pane: string, order: string,
  color: string, weight: number) {
  const cache = useRef<{ data: Corridor[]; lines: L.Polyline[] } | null>(null)
  useEffect(() => {
    if (!data) return
    if (cache.current?.data !== data)
      cache.current = { data, lines: batches(data.map(coordinates), pane, { color, weight, smoothFactor: 0.3 }) }
    return visibleLines(map, cache.current.lines, pane, order)
  }, [map, data, pane, order, color, weight])
}

export function RoadLayer({
  map, gates, roads, motorway, ramps, hit, futureRoads, futureHit, zoom, tollOnly,
}: RoadLayers & { map: L.Map; hit: Hit; futureHit: Hit; zoom: number }) {
  useEffect(() => {
    if (futureRoads) return drawFutureRoads(map, futureRoads, futureHit)
  }, [map, futureRoads, futureHit])
  const detailed = zoom >= 13

  const main = useMemo(() => {
    if (!motorway) return
    const options = { pane: 'toll-main-fill', interactive: false, smoothFactor: 0.3 }
    return {
      casing: batches(motorway.map(coordinates), 'toll-main-casing', { smoothFactor: 0.3 }),
      fill: L.geoJSON(motorway, options).getLayers() as L.Polyline[],
    }
  }, [motorway])
  useEffect(() => {
    if (!main) return
    const styles = activeStyles(detailed, tollOnly)
    for (const line of main.casing) line.setStyle(styles.casing)
    for (const line of main.fill) line.setStyle(styles.fill)
  }, [main, detailed, tollOnly])
  useEffect(() => {
    if (!main) return
    const removeCasing = visibleLines(map, main.casing, 'toll-main-casing', '391')
    const removeFill = visibleLines(map, main.fill, 'toll-main-fill', '392')
    const popup = L.popup()
    const close = () => popup.remove()
    map.on('zoomstart', close)
    hit.current = e => showCorridor(map, main.fill, popup, e)
    return () => {
      map.off('zoomstart', close)
      close()
      hit.current = null
      removeFill()
      removeCasing()
    }
  }, [map, main, hit])
  useDetail(map, detailed ? motorway : undefined, 'toll-main-median', '393', '#ffffff', 1)
  useDetail(map, detailed ? ramps : undefined, 'toll-links', '390', '#78716c', 1.7)
  useEffect(() => {
    if (!roads) return
    const lines = batches(arterialLines(roads), 'overlayPane', { weight: 2, color: '#805525', opacity: 0.72 })
    return visibleLines(map, lines)
  }, [map, roads])
  useEffect(() => {
    if (gates) return drawGates(map, gates)
  }, [map, gates])
  return null
}
