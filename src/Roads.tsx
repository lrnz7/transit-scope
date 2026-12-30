import { useEffect, useState } from 'react'
import L from 'leaflet'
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

function drawGates(map: L.Map, gates: Gate[]) {
  const pane = map.getPane(gatePane) ?? map.createPane(gatePane)
  pane.style.zIndex = '455'
  const target = matchMedia('(any-pointer: coarse)').matches ? 44 : 20
  const icon = L.divIcon({ className: 'gate-symbol', iconSize: L.point(target, target) })
  const group = L.layerGroup().addTo(map)
  for (const { geometry, properties } of gates) {
    const [lon, lat] = geometry.coordinates
    const label = gateLabel(properties.name, properties.highway_name)
    const tooltip = document.createElement('span')
    tooltip.textContent = label
    const marker = L.marker([lat, lon], {
      pane: gatePane, icon, bubblingMouseEvents: true, keyboard: false,
    }).bindTooltip(tooltip, { className: 'gate-tooltip', offset: [9, 0] }).addTo(group)
    const symbol = marker.getElement()
    symbol?.setAttribute('role', 'img')
    symbol?.setAttribute('aria-label', label)
  }
  return () => { group.remove() }
}

export function RoadLayer({
  map, gates, roads, motorway, ramps, hit, futureRoads, futureHit, zoom, tollOnly,
}: RoadLayers & { map: L.Map; hit: Hit; futureHit: Hit; zoom: number }) {
  useEffect(() => {
    if (futureRoads) return drawFutureRoads(map, futureRoads, futureHit)
  }, [map, futureRoads, futureHit])
  const detailed = zoom >= 13

  useEffect(() => {
    if (!motorway) return
    const styles = activeStyles(detailed, tollOnly)
    const casing = tollStroke(map, 'toll-main-casing', '391', motorway, styles.casing)
    const main = tollStroke(map, 'toll-main-fill', '392', motorway, styles.fill)
    const median = styles.median && tollStroke(map, 'toll-main-median', '393', motorway, styles.median)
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
  }, [map, motorway, hit, detailed, tollOnly])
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
    if (gates) return drawGates(map, gates)
  }, [map, gates])
  useEffect(() => {
    map.getPane(gatePane)?.classList.toggle('gate-detail', detailed)
  }, [map, gates, detailed])
  return null
}
