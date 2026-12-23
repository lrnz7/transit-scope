import { useEffect, useRef, useState, type RefObject } from 'react'
import L from 'leaflet'
import {
  lineStyle,
  lineTitle,
  loadPlanned,
  visibleProposal,
  type PlanFilters,
  type PlanState,
  type Proposal,
} from './lib/planned'
import { routeOffsets, whiteContrast } from './lib/proposalDetails'
import { planPopup } from './lib/planPopup'

type Props = {
  map: L.Map
  filters: PlanFilters
  report: (state: PlanState) => void
  makeSpace: () => void
  hit: RefObject<((event: L.LeafletMouseEvent) => boolean) | null>
}

function parallel(map: L.Map, track: L.LatLng[], offset: number) {
  if (!offset) return track
  const points = track.map((p) => map.project(p))
  const shifted = [track[0]]
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      delta = b.subtract(a)
    const length = a.distanceTo(b)
    if (!length) continue
    const normal = L.point(-delta.y, delta.x).multiplyBy(offset / length)
    const inset = delta.multiplyBy(Math.min(0.18, 10 / length))
    shifted.push(
      map.unproject(a.add(inset).add(normal)),
      map.unproject(b.subtract(inset).add(normal)),
    )
  }
  return [...shifted, track[track.length - 1]]
}

type Entry = {
  items: Proposal[]
  path: L.Polyline | L.CircleMarker
  casing?: L.Polyline
  offset: number
  update: (offset: number) => void
}

function createOverlay(map: L.Map, makeSpace: Props['makeSpace']) {
  const pane = map.getPane('jutpi') ?? map.createPane('jutpi')
  pane.style.zIndex = '610'
  const renderer = L.svg({ pane: 'jutpi' })
  const group = L.layerGroup().addTo(map)
  const style = { renderer, pane: 'jutpi', bubblingMouseEvents: false }
  const popup = planPopup(map, makeSpace)
  const routes = new Map<string, Entry>()
  const markers = new Map<string, Entry>()
  const byKey = new Map<string, Entry>()

  function add(items: Proposal[], offset: number): Entry {
    const { properties: p, geometry } = items[0]
    const pale = whiteContrast(p.hex) < 3
    let entry: Entry
    if (geometry.type === 'Point') {
      const [x, y] = geometry.coordinates
      const check = items.some((item) => item.properties.needsCheck)
      const tram = items.some((item) => item.properties.line === 'BT')
      const ring = items.some(
        ({ properties: q }) =>
          q.line === 'J' ||
          (q.line === 'LT' && q.tier === 1) ||
          q.source_type === 'existing_corridor',
      )
      const path = L.circleMarker([y, x], {
        ...style,
        weight: check || tram ? 2.5 : 2,
        color: check || tram || pale ? '#302b27' : p.hex,
        dashArray: check ? '4 2' : undefined,
        fillOpacity: ring && !check && !tram ? 0.03 : 1,
        fillColor: check ? '#ffbd38' : tram ? '#FCE606' : pale ? p.hex : '#fff',
        className: check ? 'jutpi-check' : ring ? 'jutpi-ring' : 'jutpi-stop',
      }).addTo(group)
      entry = {
        items,
        path,
        offset,
        update() {
          const radius = map.getZoom() >= 13 ? 6 : map.getZoom() >= 11 ? 4 : 3
          path.setRadius(check || ring || tram ? radius + 3 : radius)
        },
      }
    } else {
      const track = geometry.coordinates.map(([x, y]) => L.latLng(y, x))
      const { dashArray, weight } = lineStyle(p.line)
      const options = { ...style, dashArray, lineCap: 'butt' as const, smoothFactor: 0 }
      const casing = L.polyline(track, {
        ...options,
        interactive: false,
        weight: weight + 2,
        color: pale ? '#27374a' : '#fff',
      }).addTo(group)
      const path = L.polyline(track, {
        ...options,
        color: p.hex,
        weight,
        className: 'jutpi-' + p.line,
      }).addTo(group)
      entry = {
        items,
        path,
        casing,
        offset,
        update(next) {
          const shifted = parallel(map, track, next)
          casing.setLatLngs(shifted)
          path.setLatLngs(shifted)
        },
      }
    }
    if (!entry.casing || offset) entry.update(offset)
    entry.path.on('click', (e) => popup.open(p.key, items, e.latlng, false))
    const title = document.createElementNS('http://www.w3.org/2000/svg', 'title')
    title.textContent = items.map((f) => lineTitle(f.properties.line)).join(' / ')
    entry.path.getElement()?.append(title)
    return entry
  }

  function zoom() {
    for (const entry of markers.values()) entry.update(0)
    for (const entry of routes.values()) if (entry.offset) entry.update(entry.offset)
  }
  map.on('zoomend', zoom)

  function reconcile(items: Proposal[]) {
    const offsets = routeOffsets(items)
    const nextRoutes = new Map<string, Proposal[]>()
    const nextMarkers = new Map<string, Proposal[]>()
    byKey.clear()
    for (const item of items) {
      const { properties: p, geometry } = item
      if (geometry.type === 'LineString') nextRoutes.set(p.key, [item])
      else {
        const key = [p.stops[0].simpul, ...geometry.coordinates].join('|')
        const members = nextMarkers.get(key) ?? []
        members.push(item)
        nextMarkers.set(key, members)
      }
    }
    let addedRoute = false
    for (const [index, next] of [
      [routes, nextRoutes],
      [markers, nextMarkers],
    ] as const) {
      for (const [key, entry] of index) {
        const members = next.get(key)
        if (
          members &&
          entry.items.length === members.length &&
          members.every((v, i) => v === entry.items[i])
        )
          continue
        popup.close(entry.items[0].properties.key)
        group.removeLayer(entry.path)
        if (entry.casing) group.removeLayer(entry.casing)
        index.delete(key)
      }
      for (const [key, members] of next) {
        const offset = offsets.get(key) ?? 0
        let entry = index.get(key)
        if (!entry) {
          entry = add(members, offset)
          index.set(key, entry)
          if (entry.casing) addedRoute = true
        } else if (offset !== entry.offset) {
          entry.offset = offset
          entry.update(offset)
        }
        for (const f of members) byKey.set(f.properties.key, entry)
      }
    }
    if (addedRoute) for (const entry of markers.values()) entry.path.bringToFront()
  }

  return {
    reconcile,
    open(key: string) {
      const entry = byKey.get(key)
      if (!entry) return
      const at =
        entry.path instanceof L.CircleMarker ? entry.path.getLatLng() : entry.path.getCenter()
      map.setView(at, Math.max(14, map.getZoom()), { animate: false })
      popup.open(entry.items[0].properties.key, entry.items, at, true)
    },
    // Use the nearest projected feature in a 44 px target without adding SVG paths.
    hit(e: L.LeafletMouseEvent) {
      let best = 22
      let selected: Entry | undefined
      let at = e.latlng
      for (const index of [markers, routes])
        for (const entry of index.values()) {
          const path = entry.path
          const point =
            path instanceof L.CircleMarker
              ? map.latLngToLayerPoint(path.getLatLng())
              : path.closestLayerPoint(e.layerPoint)
          if (!point) continue
          const distance = point.distanceTo(e.layerPoint)
          if (distance < best) {
            selected = entry
            at = map.layerPointToLatLng(point)
            best = distance
          }
        }
      if (!selected) return false
      popup.open(selected.items[0].properties.key, selected.items, at, false)
      return true
    },
    destroy() {
      map.off('zoomend', zoom)
      popup.destroy()
      group.clearLayers()
      group.remove()
      renderer.remove()
    },
  }
}

export default function JutpiLayer({ map, filters, report, makeSpace, hit }: Props) {
  const [features, setFeatures] = useState<Proposal[]>()
  const overlay = useRef<ReturnType<typeof createOverlay> | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    report({ status: 'loading', visibleCount: 0 })
    loadPlanned(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setFeatures(data)
      })
      .catch(() => {
        if (!controller.signal.aborted) report({ status: 'error', visibleCount: 0 })
      })
    return () => controller.abort()
  }, [report])

  useEffect(() => {
    const instance = createOverlay(map, makeSpace)
    overlay.current = instance
    hit.current = instance.hit
    return () => {
      hit.current = null
      overlay.current = null
      instance.destroy()
    }
  }, [map, makeSpace, hit])

  useEffect(() => {
    const instance = overlay.current
    if (!instance || !features) return
    const items = features.filter((f) => visibleProposal(f, filters))
    instance.reconcile(items)
    report({ status: 'ready', items, visibleCount: items.length, open: instance.open })
  }, [features, filters, report, map, makeSpace, hit])
  return null
}
