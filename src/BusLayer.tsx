import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import L from 'leaflet'
import type { Feature, LineString, Point } from 'geojson'
import { RouteBadge } from './RouteBadge'
import { isLightRouteColor } from './lib/routeContrast'
import { fadeRoute, frameRoute } from './lib/routeMotion'
import { routeColor as color, type BusCategory, type Route, type RouteEntry } from './lib/routeSearch'

type Stop = { stop_id: string; stop_name: string; route_ids: string[] }
type BusLine = { line: L.Polyline; casing?: L.Polyline; group: L.LayerGroup; routes: Route[]; weight: number }
type Selection = { at: L.LatLng; stop?: string; routes: Route[] }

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
export type BusStop = Feature<Point, Stop>
type Feed = {
  category: Category
  lines: Feature<LineString, Route & { other_routes?: Route[] }>[]
  stops: BusStop[]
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

export function useBusFeeds(enabled: BusCategory[]) {
  const [brt, retryBrt] = useFeed(busCategories[0], enabled.includes('brt'))
  const [nonbrt, retryFeeder] = useFeed(busCategories[1], enabled.includes('nonbrt'))
  const [transjabo, retryRegional] = useFeed(busCategories[2], enabled.includes('transjabo'))
  function retry() {
    if (brt === null) retryBrt()
    if (transjabo === null) retryRegional()
    if (nonbrt === null) retryFeeder()
  }
  return { brt, nonbrt, transjabo, retry }
}

export function routeDetails(route: RouteEntry, feed: Feed) {
  const lines = feed.lines.filter(({ properties: p }) =>
    p.route_id === route.id || p.other_routes?.some(other => other.route_id === route.id))
  const stops = feed.stops.filter(stop => stop.properties.route_ids.includes(route.id))
    .sort((a, b) => a.properties.stop_name.localeCompare(b.properties.stop_name, 'id'))
  return { route, lines, stops }
}

export type BusView = {
  feeds: ReturnType<typeof useBusFeeds>
  details?: ReturnType<typeof routeDetails>
  stop?: BusStop
  closing: boolean
}

type Props = BusView & {
  map: L.Map
  reset: RefObject<(() => void) | null>
}

function routePadding() {
  const mobile = innerWidth < 760
  const panel = document.querySelector('.panel')!.getBoundingClientRect()
  const layers = document.querySelector('.layers')!.getBoundingClientRect()
  const sheet = getComputedStyle(document.querySelector('.sheet')!)
  const bottom = parseFloat(sheet.getPropertyValue('--peek')) + parseFloat(sheet.paddingBottom)
  return {
    paddingTopLeft: L.point(mobile ? 16 : panel.right + 20, mobile ? panel.bottom + 24 : 36),
    paddingBottomRight: L.point(mobile ? 68 : innerWidth - layers.left + 20, mobile ? bottom + 20 : 48),
  }
}

function useRouteHighlight(map: L.Map, details: BusView['details'], closing: boolean, stop?: BusStop) {
  const dots = useRef(new Map<string, L.CircleMarker>())
  const routeBounds = useRef<L.LatLngBounds | null>(null)
  useEffect(() => {
    if (!details) return
    const pane = map.getPane('routeFocus') ?? map.createPane('routeFocus')
    pane.style.zIndex = '470'
    const renderer = L.canvas({ pane: 'routeFocus', padding: 0.4 }).addTo(map)
    const group = L.layerGroup().addTo(map)
    const coords = details.lines.map(line => L.GeoJSON.coordsToLatLngs(line.geometry.coordinates))
    const options = { renderer, pane: 'routeFocus', bubblingMouseEvents: false }
    const outline = L.polyline(coords, { ...options, color: '#fff', weight: 10 }).addTo(group)
    L.polyline(coords, { ...options, color: '#006aff', weight: 5 }).addTo(group)
    const bounds = outline.getBounds()
    for (const { properties, geometry } of details.stops) {
      const [lon, lat] = geometry.coordinates
      const at = L.latLng(lat, lon)
      bounds.extend(at)
      const label = document.createElement('strong')
      label.textContent = properties.stop_name + ' · ' + details.route.code
      const dot = L.circleMarker(at, {
        ...options, color: '#0f172a', weight: 2, radius: 4, fillColor: '#fff', fillOpacity: 1,
      }).addTo(group).bindPopup(label, {
        className: 'route-popup', maxWidth: Math.min(190, innerWidth - 144), autoPanPaddingTopLeft: [12, 76],
      })
      dot.on('popupopen', ({ popup }) => {
        popup.getElement()?.querySelector('.leaflet-popup-close-button')?.setAttribute('aria-label', 'Tutup informasi halte')
      })
      dots.current.set(properties.stop_id, dot)
    }
    routeBounds.current = bounds
    return () => {
      routeBounds.current = null
      dots.current.clear()
      group.remove()
      renderer.remove()
    }
  }, [map, details])
  useEffect(() => {
    if (closing || !details) return
    if (!stop) {
      const bounds = routeBounds.current
      if (bounds?.isValid()) return frameRoute(map, bounds, routePadding)
      return
    }
    const dot = dots.current.get(stop.properties.stop_id)
    if (!dot) return
    const { paddingTopLeft, paddingBottomRight } = routePadding()
    const offset = paddingTopLeft.subtract(paddingBottomRight).divideBy(2)
    const center = map.unproject(map.project(dot.getLatLng(), 17).subtract(offset), 17)
    map.stop().setView(center, 17, { animate: false })
    dot.openPopup()
  }, [map, details, closing, stop])
}

export function BusLayer({ map, feeds: { brt, nonbrt, transjabo, retry }, details, stop, closing, reset }: Props) {
  const [selection, select] = useState<Selection>()
  const [content] = useState(() => document.createElement('div'))

  const sync = useRef<(feeds: Feed[], dim: boolean) => void>(() => {})
  const redraw = useRef<() => void>(() => {})
  const dimLevel = useRef(0)

  useEffect(() => {
    let feeds: Feed[] = []
    const mounted = new Map<Feed, BusLine[]>()
    const dots = new Map<string, L.CircleMarker>()
    const visible = new Map<Feed, Map<string, Feed['stops'][number]>>()
    const paths = L.layerGroup().addTo(map)
    const markers = L.layerGroup().addTo(map)
    const index = new Map<string, Route>()
    let pinned: Route[] = []
    let dimmed = false

    function focus(active: Route[]) {
      const ids = new Set(active.map((route) => route.route_id))
      for (const lines of mounted.values()) for (const { line, casing, group, routes, weight } of lines) {
        const match = !dimmed && routes.some((r) => ids.has(r.route_id))
        if (line.options.className === 'nonbrt') {
          const visible = map.getZoom() >= 13 || (pinned.length > 0 && match)
          if (visible !== paths.hasLayer(group)) {
            if (visible) paths.addLayer(group)
            else paths.removeLayer(group)
          }
          if (!visible) continue
        }
        const muted = !dimmed && ids.size > 0 && !match
        const base = muted ? 0.15 : match || casing ? 1 : 0.45
        const level = dimLevel.current
        const opacity = level === 1 ? 0.1 : base + (0.1 - base) * level
        const width = match ? weight + 3 : weight
        if (line.options.opacity !== opacity || line.options.weight !== width) {
          line.setStyle({ opacity, weight: width,
            ...(line.options.className === 'nonbrt' && line.options.weight !== width
              ? { color: match ? '#006aff' : color(routes[0]) } : {}) })
          casing?.setStyle({
            opacity: muted ? 0.1 : 0.8 - 0.7 * level, weight: width + 2,
          })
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
      const current = dimmed ? [] : feeds.filter(({ category }) => map.getZoom() >= category.minZoom)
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
    redraw.current = () => focus(pinned)
    sync.current = (next, dim) => {
      if (dim !== dimmed) {
        dimmed = dim
        clear()
      }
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
    sync.current([brt, transjabo, nonbrt].filter((feed): feed is Feed => !!feed), !!details)
  }, [map, brt, transjabo, nonbrt, reset, details])

  useRouteHighlight(map, details, closing, stop)

  useEffect(() => {
    const pane = map.getPane('routeFocus')
    const from = dimLevel.current
    const target = details && !closing ? 1 : 0
    const initialOpacity = closing ? Number(pane?.style.opacity || 1) : 0
    if (!details) {
      if (from) {
        dimLevel.current = 0
        redraw.current()
      }
      return
    }
    return fadeRoute(progress => {
      if (pane) pane.style.opacity = String(closing ? initialOpacity * (1 - progress) : progress)
      const level = from + (target - from) * progress
      if (level === dimLevel.current) return
      dimLevel.current = level
      redraw.current()
    })
  }, [map, details, closing])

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
        <button onClick={retry}>Coba lagi</button>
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
