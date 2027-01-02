import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import L from 'leaflet'
import type { Feature, LineString, Point } from 'geojson'
import { RouteBadge } from './RouteBadge'
import { isLightRouteColor } from './lib/routeContrast'

type Route = {
  route_id: string
  route_short_name: string
  route_long_name: string
  route_color: string
}
type Stop = { stop_id: string; stop_name: string; route_ids: string[] }
type BusLine = { line: L.Polyline; casing?: L.Polyline; group: L.LayerGroup; routes: Route[]; weight: number }
type Selection = { at: L.LatLng; stop?: string; routes: Route[] }

function color(route?: Route) {
  const hex = route?.route_color?.replace(/^#/, '')
  return hex && /^[a-f0-9]{6}$/i.test(hex) ? '#' + hex : '#176b78'
}

async function read<T>(name: string, signal: AbortSignal): Promise<T[]> {
  const response = await fetch('/data/bus-' + name + '.geojson', { signal })
  if (!response.ok) throw new Error(name)
  const data = await response.json()
  if (data.type !== 'FeatureCollection' || !Array.isArray(data.features)) throw new Error(name)
  return data.features
}

export const busCategories = [
  { key: 'brt', label: 'Koridor utama (1–14)', color: '#176b78', minZoom: 13, weight: 4 },
  { key: 'nonbrt', label: 'Rute pengumpan', color: '#64748b', minZoom: 15, weight: 2 },
  {
    key: 'transjabo',
    label: 'Lintas kota (B/D/S/T/P)',
    color: '#68599b',
    minZoom: 15,
    weight: 3,
  },
] as const
type Category = (typeof busCategories)[number]
export type BusCategory = Category['key']
type Feed = {
  category: Category
  lines: Feature<LineString, Route & { other_routes?: Route[] }>[]
  stops: Feature<Point, Stop>[]
}

function useFeed(category: Category, enabled: boolean) {
  const [data, setData] = useState<Feed | null>()
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    const { signal } = controller
    Promise.all([
      read<Feed['lines'][number]>(category.key + '-routes', signal),
      read<Feed['stops'][number]>(category.key + '-stops', signal),
    ])
      .then(([lines, stops]) => {
        if (!signal.aborted) setData({ category, lines, stops })
      })
      .catch(() => {
        if (!signal.aborted) setData(null)
      })
    return () => {
      controller.abort()
      setData(undefined)
    }
  }, [category, enabled, attempt])
  return [enabled ? data : undefined, () => setAttempt(n => n + 1)] as const
}

function routeLabel(route: Route) {
  return [route.route_short_name || route.route_id, route.route_long_name]
    .filter(Boolean)
    .join(' · ')
}

type Props = {
  map: L.Map
  enabled: BusCategory[]
  reset: RefObject<(() => void) | null>
}

export function BusLayer({ map, enabled, reset }: Props) {
  const [brt, retryBrt] = useFeed(busCategories[0], enabled.includes('brt'))
  const [nonbrt, retryFeeder] = useFeed(busCategories[1], enabled.includes('nonbrt'))
  const [transjabo, retryRegional] = useFeed(busCategories[2], enabled.includes('transjabo'))
  const [selection, select] = useState<Selection>()
  const [content] = useState(() => document.createElement('div'))

  const sync = useRef<(feeds: Feed[]) => void>(() => {})

  useEffect(() => {
    let feeds: Feed[] = []
    const mounted = new Map<Feed, BusLine[]>()
    const dots = new Map<string, L.CircleMarker>()
    const visible = new Map<Feed, Map<string, Feed['stops'][number]>>()
    const paths = L.layerGroup().addTo(map)
    const markers = L.layerGroup().addTo(map)
    const index = new Map<string, Route>()
    let pinned: Route[] = []

    function focus(active: Route[]) {
      const ids = new Set(active.map((route) => route.route_id))
      for (const lines of mounted.values()) for (const { line, casing, group, routes, weight } of lines) {
        const match = routes.some((r) => ids.has(r.route_id))
        if (line.options.className === 'nonbrt') {
          const visible = map.getZoom() >= 13 || (pinned.length > 0 && match)
          if (visible !== paths.hasLayer(group)) {
            if (visible) paths.addLayer(group)
            else paths.removeLayer(group)
          }
          if (!visible) continue
        }
        const opacity = match ? 1 : ids.size ? 0.15 : casing ? 1 : 0.45
        const width = match ? weight + 3 : weight
        if (line.options.opacity !== opacity || line.options.weight !== width) {
          line.setStyle({ opacity, weight: width,
            color: match && line.options.className === 'nonbrt' ? '#006aff' : color(routes[0]) })
          casing?.setStyle({ opacity: ids.size && !match ? 0.1 : 0.8, weight: width + 2 })
        }
      }
    }

    function clear() {
      pinned = []
      reset.current = null
      select(undefined)
      focus(pinned)
    }

    function bind(path: L.Path, routes: Route[], stop?: string) {
      path.bindTooltip(
        () => {
          const label = document.createElement('span')
          for (const text of [stop, ...routes.map(routeLabel)]) {
            if (!text) continue
            const row = document.createElement('span')
            row.textContent = text
            label.append(row)
          }
          return label
        },
        { sticky: true, className: 'bus-tooltip' },
      )
      path.on('mouseover', () => focus(pinned.length ? pinned : routes))
      path.on('mouseout', () => focus(pinned))
      path.on('click', (e) => {
        L.DomEvent.stopPropagation(e)
        path.closeTooltip()
        pinned = routes
        reset.current = clear
        focus(routes)
        select({ at: e.latlng, routes, stop })
      })
    }

    function mount(feed: Feed) {
      const { category, lines: shapes } = feed
      const lines: BusLine[] = []
      mounted.set(feed, lines)
      for (const { geometry, properties } of shapes) {
        const routes = [properties, ...(properties.other_routes ?? [])]
        for (const route of routes) index.set(route.route_id, route)
        const coords = L.GeoJSON.coordsToLatLngs(geometry.coordinates)
        const options = {
          className: category.key,
          color: color(properties),
          bubblingMouseEvents: false,
        }
        const hitbox = L.polyline(coords, { ...options, weight: 14, opacity: 0 })
        const group = L.layerGroup([hitbox])
        const casing = isLightRouteColor(options.color) ? L.polyline(coords, {
          color: '#334155', weight: category.weight + 2, opacity: 0.8, interactive: false,
        }).addTo(group) : undefined
        const line = L.polyline(coords, {
          ...options,
          weight: category.weight,
          opacity: casing ? 1 : 0.45,
        }).addTo(group)
        if (category.key !== 'nonbrt') paths.addLayer(group)
        lines.push({ line, casing, group, routes, weight: category.weight })
        bind(hitbox, routes)
        bind(line, routes)
      }
    }

    function updateStops() {
      const current = feeds.filter(({ category }) => map.getZoom() >= category.minZoom)
      focus(pinned)
      const changed = new Set<string>()
      for (const [feed, stops] of visible) {
        if (current.includes(feed)) continue
        for (const id of stops.keys()) changed.add(id)
        visible.delete(feed)
      }
      for (const feed of current) {
        if (visible.has(feed)) continue
        const stops = new Map(feed.stops.map(stop => [stop.properties.stop_id, stop]))
        visible.set(feed, stops)
        for (const id of stops.keys()) changed.add(id)
      }
      for (const id of changed) {
        const dot = dots.get(id)
        if (dot) markers.removeLayer(dot)
        dots.delete(id)
        const members = current.flatMap(feed => visible.get(feed)?.get(id) ?? [])
        if (!members.length) continue
        const [lon, lat] = members[0].geometry.coordinates
        const at = L.latLng(lat, lon)
        const stop = members[0].properties.stop_name
        const routes = members.flatMap(member =>
          member.properties.route_ids.flatMap(key => index.get(key) ?? []))
        const stopColor = color(routes[0])
        const light = isLightRouteColor(stopColor)
        const marker = L.circleMarker(at, {
          radius: 5,
          color: light ? '#334155' : stopColor,
          weight: 2,
          fillColor: light ? stopColor : '#fff',
          fillOpacity: 1,
          bubblingMouseEvents: false,
        }).addTo(markers)
        dots.set(id, marker)
        bind(marker, routes, stop)
      }
    }
    sync.current = next => {
      for (const [feed, lines] of mounted) {
        if (next.includes(feed)) continue
        for (const { group, routes } of lines) {
          paths.removeLayer(group)
          for (const route of routes) index.delete(route.route_id)
        }
        mounted.delete(feed)
      }
      for (const feed of next) if (!mounted.has(feed)) mount(feed)
      feeds = next
      if (pinned.some(route => !index.has(route.route_id))) clear()
      updateStops()
    }
    map.on('zoomend', updateStops)
    return () => {
      map.off('zoomend', updateStops)
      paths.remove()
      markers.remove()
      reset.current = null
      select(undefined)
    }
  }, [map, reset])

  useEffect(() => {
    sync.current([brt, transjabo, nonbrt].filter((feed): feed is Feed => !!feed))
  }, [map, brt, transjabo, nonbrt, reset])

  useLayoutEffect(() => {
    if (!selection) return
    const mobile = innerWidth < 760
    const close = () => reset.current?.()
    const popup = L.popup({
      closeOnClick: false,
      maxWidth: mobile ? Math.min(220, innerWidth - 120) : 220,
      maxHeight: 180,
      autoPanPaddingTopLeft: mobile ? [6, 70] : [innerWidth >= 990 ? 390 : 350, 12],
      autoPanPaddingBottomRight: [66, mobile ? 250 : 24],
    })
      .setLatLng(selection.at)
      .setContent(content)
      .openOn(map)
      .on('remove', close)
    popup.getElement()?.querySelector('.leaflet-popup-close-button')
      ?.setAttribute('aria-label', 'Tutup informasi bus')
    return () => {
      popup.off('remove', close)
      popup.remove()
    }
  }, [map, selection, content, reset])

  if (!selection && (brt === null || transjabo === null || nonbrt === null))
    return (
      <div className="bus-error surface tj-error" role="alert">
        Data bus gagal dimuat.
        <button onClick={() => {
          if (brt === null) retryBrt()
          if (transjabo === null) retryRegional()
          if (nonbrt === null) retryFeeder()
        }}>Coba lagi</button>
      </div>
    )
  if (!selection) return null
  return createPortal(
    <>
      <strong>{selection.stop ?? 'Rute bus'}</strong>
      {!selection.routes.length && <div>Rute halte belum diketahui.</div>}
      {selection.routes.map((route) => (
        <div className="bus-route" key={route.route_id}>
          <RouteBadge code={route.route_short_name || route.route_id} color={color(route)} />
          {route.route_long_name}
        </div>
      ))}
    </>,
    content,
  )
}
