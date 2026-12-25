import { Component, lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ComponentProps } from 'react'
import { createPortal } from 'react-dom'
import { CornersOut, Crosshair, Minus, Plus } from '@phosphor-icons/react'
import L from 'leaflet'
import type { Position } from 'geojson'
import { attachBase, type Base } from './lib/basemap'
import { mapBounds } from './lib/geocoding'
import { BusLayer, type BusCategory } from './BusLayer'
import { slots, type NearestGates } from './lib/saw'
import { RoadLayer, type RoadLayers } from './Roads'
import { tjConnections, tjRadiusM } from './lib/tj'
import type { NearbyZones } from './lib/tjIsochrones'
import type { TjIndex, TjResult } from './tj-scoring.js'
import { LocateButton } from './LocateButton'
import { Hotspot } from './Hotspot'
import { edgePan } from './lib/edgePan'
import type { Network, Station } from './lib/network'
import type { WalkingIndex } from './lib/isochrones'
import type { PlanFilters, PlanState } from './lib/planned'
import { colorFor } from './lib/railColors'
import { radii, type Report } from './lib/scoring'

class PlanBoundary extends Component<ComponentProps<typeof import('./JutpiLayer').default>> {
  // Retry mounts a fresh lazy component so a rejected import is not reused.
  Layer = lazy(() => import('./JutpiLayer'))
  state = {failed:false}
  static getDerivedStateFromError() { return {failed:true} }
  componentDidCatch() { this.props.report({status:'error',visibleCount:0}) }
  render() {
    const Layer = this.Layer
    return this.state.failed ? null : <Suspense fallback={null}><Layer {...this.props} /></Suspense>
  }
}

const monas: L.LatLngTuple = [-6.1754, 106.8272]
function resetView(map: L.Map) {
  map.setView(monas, 11, { animate: false })
}
const ll = ([x, y]: Position) => L.latLng(y, x)
export const metersText = (n: number) => n.toLocaleString('id-ID') + ' m'
const pinColors = ['#2568ed', '#ed6710', '#087461', '#8046a0', '#805525']

// Lines and labels must use the same platform, even when several share a parent.
function tjLinks(index: TjIndex, result: TjResult, slot: number) {
  return tjConnections(result).flatMap(link => {
    const platform = index.clusters.get(link.stop.cluster_id)?.stops
      .find(s => s.properties.stop_id === link.stop.stop_id)
    if (!platform) return []
    const end = L.latLng(platform.lat, platform.lon)
    const color = link.outside ? '#788394' : pinColors[slot]
    return [{ ...link, end, color }]
  })
}

const mobile = () => window.innerWidth < 760
const homeZoom = () => (mobile() ? 14 : window.innerHeight < 700 ? 14 : 14.5)

const motion = () => !matchMedia('(prefers-reduced-motion: reduce)').matches
const flight = () => ({ animate: motion(), duration: 0.7, easeLinearity: 0.25 })

function focusPoint(map: L.Map, point: Position, zoom = homeZoom()) {
  const offset = mobile()
    ? [0, -Math.min(84, innerHeight * 0.095)]
    : [Math.min(160, innerWidth * 0.14), 0]
  const target = map.unproject(
    map.project(ll(point), zoom).subtract(L.point(offset[0], offset[1])),
    zoom,
  )
  map.flyTo(target, zoom, flight())
}

// The React markers share a pane. Transform it once per zoom frame, then lay out labels at rest.
function trackMarkers(map: L.Map) {
  const pane = map.getPane('markerPane')!
  pane.classList.add('leaflet-zoom-animated')
  let origin = map.getPixelOrigin()
  let zoom = map.getZoom()
  function transform(nextZoom: number, nextOrigin: L.Point) {
    const scale = map.getZoomScale(nextZoom, zoom)
    L.DomUtil.setTransform(pane, origin.multiplyBy(scale).subtract(nextOrigin), scale)
  }
  map.on('movestart', () => pane.classList.add('moving'))
  map.on('zoomanim', ({ center, zoom }: L.ZoomAnimEvent) => {
    const start = map.project(center, zoom).subtract(map.getSize().divideBy(2))
    transform(zoom, start.subtract(map.containerPointToLayerPoint([0, 0])).round())
  })
  map.on('zoom', () => transform(map.getZoom(), map.getPixelOrigin()))
  map.on('moveend', () => {
    origin = map.getPixelOrigin()
    zoom = map.getZoom()
    pane.style.transform = ''
    pane.classList.remove('moving')
  })
}

function focusPins(map: L.Map, reports: (Report | null)[]) {
  const pins = reports.flatMap((r) => (r ? [r.point] : []))
  if (!pins.length) return resetView(map)
  if (pins.length === 1) return focusPoint(map, pins[0])
  const points = pins.map(ll)
  const short = innerHeight <= 565
  map.flyToBounds(L.latLngBounds(points), {
    paddingTopLeft: mobile() ? [42, short ? 106 : 145] : [innerWidth >= 990 ? 424 : 376, 90],
    paddingBottomRight: mobile() ? [80, short ? 184 : 274] : [innerWidth >= 970 ? 270 : 96, 100],
    maxZoom: homeZoom(),
    ...flight(),
  })
}

export type MapNavigation = { point: Position; fly: boolean } | 'reset' | null

interface Props extends RoadLayers {
  tj: boolean
  tjIndex?: TjIndex | null
  tjResults: (TjResult | null)[] | null
  nearbyTj?: NearbyZones
  showTjStops: boolean
  moveTjPin: (slot: number, point?: Position) => void
  walking?: WalkingIndex | null
  walkReport?: Report | null
  nearest: NearestGates
  hotspot: boolean
  bus: BusCategory[]
  planned: PlanFilters | null
  onPlanState: (state: PlanState) => void
  planAttempt: number
  makeSpace: () => void
  network: Network
  base: Base
  navigation: MapNavigation
  comparing: boolean
  reports: (Report | null)[]
  active: number
  selected: Station | null
  modes: string[]
  place: (point: Position, fly?: boolean) => void
  inspect: (station: Station) => void
}

export function MapView(props: Props) {
  const { base, navigation, comparing, network, reports, active, selected, modes, place } = props
  const lastNavigation = useRef<Props['navigation']>(null)
  const initialized = useRef(false)
  const element = useRef<HTMLDivElement>(null)
  const scale = useRef<HTMLSpanElement>(null)
  const railPaths = useRef(new Map<L.Polyline, string>())
  const resetBus = useRef<(() => void) | null>(null)
  const planHit = useRef<((event: L.LeafletMouseEvent) => boolean) | null>(null)
  const [map, setMap] = useState<L.Map>()
  const { tjIndex, tjResults } = props
  const tjStops = props.showTjStops ? tjIndex : null
  const tjHit = useRef<((event: L.LeafletMouseEvent) => boolean) | null>(null)
  useLayoutEffect(() => {
    if (!map || !tjIndex || !tjResults?.some(Boolean)) return
    const pane = map.getPane('tjAccess') ?? map.createPane('tjAccess')
    pane.style.zIndex = '460'
    pane.style.pointerEvents = 'none'
    const renderer = L.canvas({ pane: 'tjAccess' })
    const group = L.layerGroup().addTo(map)
    const style = { pane: 'tjAccess', renderer, interactive: false }
    const targets: { end: L.LatLng; line: L.Polyline; text: string }[] = []
    // Draw all occupied slots, even while the user is choosing a new pin.
    const order = [...tjResults.keys()].filter(i => tjResults[i] && reports[i])
      .sort((a, b) => Number(a === active) - Number(b === active))
    for (const slot of order) {
      const center = ll(reports[slot]!.point)
      L.circle(center, {
        ...style, radius: tjRadiusM, color: pinColors[slot], weight: 1.4,
        opacity: slot === active ? 0.75 : 0.55, fillOpacity: 0.045,
      }).addTo(group)
    }
    for (const slot of order) {
      const center = ll(reports[slot]!.point)
      for (const { stop, solid, outside, end, color } of tjLinks(tjIndex, tjResults[slot]!, slot).reverse()) {
        const opacity = outside ? 0.62 : slot === active ? 1 : 0.8
        const line = L.polyline([center, end], {
          ...style, color, opacity, weight: solid ? 2.6 : 1.8, dashArray: solid ? undefined : '5 6',
        }).addTo(group)
        L.circleMarker(end, {
          ...style, color, opacity, radius: solid ? 5 : 4, weight: 2,
          fillColor: solid ? color : '#fff', fillOpacity: outside ? 0.7 : 1,
        }).addTo(group)
        const text = `Pin ${slots[slot]} · ${stop.stop_name} · ${metersText(Math.round(stop.distanceM))}`
        targets.push({ end, line, text: text + (outside ? ' · Di luar 1.200 m' : '') })
      }
    }

    // One transient label avoids stacking names at adjacent or coincident platforms.
    const tip = L.tooltip({ className: 'rail-tooltip tj-tooltip', offset: [8, -12] })
    const label = document.createElement('span')
    let timeout: number | undefined
    function hide() {
      clearTimeout(timeout)
      tip.remove()
    }
    const show = (event: L.LeafletMouseEvent) => {
      const tap = event.type === 'click'
      if (!event.layerPoint) return false
      const hit = targets.findLast(({ end, line }) =>
        event.layerPoint.distanceTo(map.latLngToLayerPoint(end)) <= (tap ? 10 : 6) ||
        (!tap && (line.closestLayerPoint(event.layerPoint)?.distanceTo(event.layerPoint) ?? Infinity) <= 4))
      if (!hit || event.originalEvent?.buttons) {
        hide()
        return false
      }
      clearTimeout(timeout)
      label.textContent = hit.text
      tip.setLatLng(event.latlng).setContent(label).addTo(map)
      if (tap) timeout = window.setTimeout(hide, 2400)
      return true
    }
    tjHit.current = show
    const events = { mousemove: show, mouseout: hide, movestart: hide, zoomstart: hide }
    map.on(events)
    return () => {
      map.off(events)
      tjHit.current = null
      hide()
      group.remove()
      renderer.remove()
    }
  }, [map, tjIndex, tjResults, reports, active])
  useEffect(() => {
    if (!map || !tjStops) return
    // A non-interactive Canvas keeps pin placement available even on dense platforms.
    const pane = map.getPane('tjStops') ?? map.createPane('tjStops')
    pane.style.pointerEvents = 'none'
    pane.style.zIndex = '450'
    const renderer = L.canvas({ pane: 'tjStops' })
    const group = L.layerGroup().addTo(map)
    const colors = getComputedStyle(map.getContainer())
    const markers = [...tjStops.clusters.values()].flatMap(cluster => cluster.stops)
      .sort((a, b) => Number(a.properties.needs_review) - Number(b.properties.needs_review))
    const draw = () => {
      group.clearLayers()
      const bounds = map.getBounds().pad(0.1)
      const size = map.getZoom() < 13 ? 2 : 4
      for (const { lat, lon, properties: p } of markers) {
        if (!bounds.contains([lat, lon])) continue
        const color = p.needs_review ? '--tj-review' : p.facility_verified_brt ? '--blue' : '--tj-other'
        L.circleMarker([lat, lon], {
          renderer, interactive: false, radius: size + (p.needs_review ? 2 : 0),
          color: '#fff', weight: 1, fillOpacity: 1, fillColor: colors.getPropertyValue(color).trim(),
        }).addTo(group)
      }
    }
    draw()
    map.on('moveend', draw)
    return () => {
      map.off('moveend', draw)
      group.remove()
      renderer.remove()
    }
  }, [map, tjStops])
  const { nearbyTj } = props
  useEffect(() => {
    if (!map || !nearbyTj?.length) return
    const pane = map.getPane('tjZones') ?? map.createPane('tjZones')
    pane.style.zIndex = '390'
    pane.style.pointerEvents = 'none'
    const renderer = L.canvas({ pane: 'tjZones' })
    const group = L.layerGroup().addTo(map)
    for (const { rings } of nearbyTj) {
      for (const radius of [1200, 1000, 800] as const) {
        L.geoJSON(rings.get(radius), {
          pane: 'tjZones', interactive: false,
          style: { renderer, color: '#087461', weight: 1, opacity: 0.55, fillOpacity: 0.08 },
        }).addTo(group)
      }
    }
    return () => {
      group.remove()
      renderer.remove()
    }
  }, [map, nearbyTj])
  const { walking, walkReport } = props
  useEffect(() => {
    if (!map || !walking || !walkReport?.nearest.length) return
    const pane = map.getPane('walking') ?? map.createPane('walking')
    pane.style.zIndex = '390'
    pane.style.pointerEvents = 'none'
    const renderer = L.canvas({ pane: 'walking' })
    const group = L.layerGroup().addTo(map)
    for (const { station } of walkReport.nearest) {
      for (const zone of walking.rings(station.properties.id)) {
        L.geoJSON(zone, {
          pane: 'walking', interactive: false,
          style: { renderer, color: '#087461', weight: 1, opacity: 0.48, fillOpacity: 0.08 },
        }).addTo(group)
      }
    }
    return () => {
      group.remove()
      renderer.remove()
    }
  }, [map, walking, walkReport])
  const [missingTiles, setMissingTiles] = useState(false)
  const [, refresh] = useState(0)
  useLayoutEffect(() => {
    const view = L.map(element.current!, {
      preferCanvas: true,
      zoomControl: false,
      attributionControl: false,
      zoomSnap: 0.25,
      minZoom: 8,
      maxZoom: 19,
      doubleClickZoom: false,
      zoomAnimation: true,
      fadeAnimation: false,
      markerZoomAnimation: true,
      wheelDebounceTime: 55,
      wheelPxPerZoomLevel: 110,
      maxBounds: mapBounds,
      maxBoundsViscosity: 1,
    })
    resetView(view)
    trackMarkers(view)
    let pending = 0
    const updateMarkers = () => refresh((n) => n + 1)
    view.on('moveend', () => {
      clearTimeout(pending)
      if (view.getContainer().hasAttribute('data-edge-pan'))
        pending = window.setTimeout(updateMarkers, 80)
      else updateMarkers()
    })
    const bar = L.control.scale({ imperial: false, maxWidth: 100 }).addTo(view)
    scale.current?.append(bar.getContainer()!)
    setMap(view)
    return () => {
      clearTimeout(pending)
      view.remove()
    }
  }, [])
  useLayoutEffect(() => {
    if (map) return attachBase(map, base, setMissingTiles)
  }, [map, base])
  useEffect(() => {
    if (map) return edgePan(map)
  }, [map])
  useEffect(() => {
    if (!map) return
    const drop = (e: L.LeafletMouseEvent) => {
      if (resetBus.current) resetBus.current()
      else if (!tjHit.current?.(e) && !planHit.current?.(e)) place([e.latlng.lng, e.latlng.lat])
    }
    map.on('click', drop)
    return () => {
      map.off('click', drop)
    }
  }, [map, place])
  useEffect(() => {
    if (map && selected)
      focusPoint(map, selected.geometry.coordinates, Math.max(homeZoom(), map.getZoom()))
  }, [map, selected])
  useEffect(() => {
    if (!map || selected) return
    if (navigation && lastNavigation.current !== navigation) {
      if (navigation === 'reset') resetView(map)
      else if (navigation.fly) focusPoint(map, navigation.point, 15)
      else map.panTo(ll(navigation.point), { animate: motion(), duration: 0.45 })
    } else if (initialized.current && reports.some(Boolean)) focusPins(map, reports)
    initialized.current = true
    lastNavigation.current = navigation
  }, [map, reports, selected, navigation, comparing])
  useEffect(() => {
    if (!map || !modes.length) return
    const tip = L.tooltip({ className: 'rail-tooltip', offset: [8, -12] })
    const label = document.createElement('span')
    let timeout: number | undefined
    function hide() {
      clearTimeout(timeout)
      tip.remove()
    }
    function show(event: L.LeafletMouseEvent) {
      if (event.originalEvent.buttons || resetBus.current) return hide()
      const names = new Set<string>()
      const radius = event.type === 'click' ? 10 : 5
      for (const [path, name] of railPaths.current) {
        const point = path.closestLayerPoint(event.layerPoint)
        if (point && point.distanceTo(event.layerPoint) <= radius) names.add(name)
      }
      if (!names.size) return hide()
      clearTimeout(timeout)
      label.textContent = [...names].join(' · ')
      tip.setLatLng(event.latlng).setContent(label).addTo(event.target)
      if (event.type === 'click') timeout = window.setTimeout(hide, 2400)
    }
    const events = { mousemove: show, click: show, mouseout: hide, dragstart: hide, zoomstart: hide }
    map.on(events)
    return () => {
      map.off(events)
      hide()
    }
  }, [map, modes])
  const detailed = map && map.getZoom() >= 13
  useLayoutEffect(() => {
    if (!map || !modes.length) return
    const group = L.layerGroup().addTo(map)
    const order =
      reports.length > 2 ? [active] : [...reports.keys()].filter((i) => i !== active).concat(active)
    for (const slot of walking ? [] : order)
      reports[slot]?.buffers.forEach((buffer, i) => {
        const on = slot === active
        L.geoJSON(buffer, {
          interactive: false,
          style: {
            color: pinColors[slot],
            opacity: (0.83 - i * 0.12) * (on ? 1 : 0.66),
            weight: on ? 1.6 : 1.15,
            fillOpacity: [0.11, 0.08, 0.06][i] * (on ? 1 : 0.45),
            dashArray: i === 2 ? '6 5' : undefined,
          },
        }).addTo(group)
      })
    const paths = railPaths.current
    function drawRail(coords: L.LatLng[], style: L.PathOptions, name: string) {
      const path = L.polyline(coords, { ...style, interactive: false }).addTo(group)
      paths.set(path, name)
    }
    const visible = network.lines.filter((l) => modes.includes(l.properties.mode))
    const routes = visible.filter((l) => l.properties.id !== 'basoetta')
    const basoetta = visible.find((l) => l.properties.id === 'basoetta')
    const stroke = detailed ? 5 : 3.5
    for (const line of routes) {
      L.geoJSON(line, { interactive: false, style: { color: '#fff', weight: stroke + 3 } }).addTo(
        group,
      )
    }
    for (const [index, { geometry, properties }] of routes.entries()) {
      const coords = geometry.coordinates.map(ll)
      const common = routes
        .slice(0, index)
        .find(
          (l) =>
            l.geometry.coordinates[0].join() === geometry.coordinates[0].join() &&
            l.properties.mode === properties.mode,
        )
      let count = 0
      if (common) {
        while (
          count < coords.length &&
          common.geometry.coordinates[count]?.join() === geometry.coordinates[count].join()
        )
          count++
      }
      const style = { color: colorFor(properties), weight: stroke }
      const name = properties.mode + ' · ' + properties.name
      if (count > 1) drawRail(coords.slice(0, count), { ...style, dashArray: '10 14' }, name)
      drawRail(coords.slice(Math.max(0, count - 1)), style, name)
    }
    // Draw the complete airport service last, without a white casing over shared tracks.
    if (basoetta) {
      drawRail(
        basoetta.geometry.coordinates.map(ll),
        { color: colorFor(basoetta.properties), weight: 3 },
        basoetta.properties.name,
      )
    }
    for (const slot of order) {
      const report = reports[slot]
      if (!report) continue
      const on = slot === active
      for (const { station } of report.nearest) {
        const ends = [ll(report.point), ll(station.geometry.coordinates)]
        L.polyline(ends, {
          color: '#fff',
          weight: on ? 4 : 3,
          opacity: on ? 1 : 0.7,
          interactive: false,
        }).addTo(group)
        L.polyline(ends, {
          color: pinColors[slot],
          opacity: on ? 1 : 0.75,
          weight: on ? 2.4 : 1.8,
          dashArray: '5 6',
          interactive: false,
        }).addTo(group)
      }
    }
    return () => {
      paths.clear()
      group.remove()
    }
  }, [map, network, reports, active, modes, detailed, walking])
  useEffect(() => {
    const pin = reports[active]
    if (!map || !pin || !props.nearest[active]?.length) return
    const group = L.layerGroup().addTo(map)
    for (const gate of props.nearest[active]) {
      const end = ll(gate.coordinates)
      const style = { color: '#334EAC', interactive: false, weight: 1.5 }
      L.polyline([ll(pin.point), end], { ...style, dashArray: '4 5' }).addTo(group)
      L.circleMarker(end, { ...style, radius: 10, opacity: 0.7, fillOpacity: 0.12 }).addTo(group)
    }
    return () => {
      group.remove()
    }
  }, [map, props.nearest, reports, active])
  const overview = () => {
    if (!map) return
    const points = network.stations.filter((s) => s.properties.modes.some((m) => modes.includes(m)))
    if (!points.length) return resetView(map)
    map.flyToBounds(L.latLngBounds(points.map((s) => ll(s.geometry.coordinates))), {
      paddingTopLeft: mobile() ? [24, 100] : [innerWidth >= 990 ? 398 : 362, 55],
      paddingBottomRight: mobile() ? [24, 210] : [innerWidth >= 970 ? 275 : 96, 55],
      ...flight(),
    })
  }
  return (
    <>
      <div
        ref={element}
        className="map"
        data-hotspot={props.hotspot}
        aria-label={
          (props.tj ? 'Peta TransJakarta. ' : 'Peta jaringan rel. ') +
          'Gunakan panah, lalu Enter untuk menaruh Pin ' +
          slots[active] +
          ' di tengah peta.'
        }
        onKeyDown={(e) => {
          if (map && e.key === 'Enter' && e.target === element.current) {
            const center = map.getCenter()
            place([center.lng, center.lat])
          }
        }}
      />
      {map && props.planned && (
        <PlanBoundary key={props.planAttempt} map={map} report={props.onPlanState}
          makeSpace={props.makeSpace} filters={props.planned} hit={planHit} />
      )}
      {map && <RoadLayer map={map} gates={props.gates} roads={props.roads} />}
      {map && props.bus.length > 0 && <BusLayer map={map} enabled={props.bus} reset={resetBus} />}
      {map && createPortal(<Markers {...props} map={map} />, map.getPane('markerPane')!)}
      <div className="credit">
        <span className="map-author">
          <span className="scale-bar" ref={scale} />© Lorenzo Calvin (2026)
        </span>
        {map && <Hotspot map={map} network={network} enabled={props.hotspot} />}
        {missingTiles && <span role="status">Peta jalan tidak tersedia</span>}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
          © OpenStreetMap contributors
        </a>
        {base === 'carto' && (
          <a href="https://carto.com/attributions" target="_blank" rel="noopener noreferrer">
            © CARTO
          </a>
        )}
      </div>
      <nav aria-label="Kontrol peta" className="map-tools">
        <button
          className="surface"
          title="Tampilkan seluruh jaringan"
          aria-label="Tampilkan seluruh jaringan"
          onClick={overview}
        >
          <CornersOut />
        </button>
        <button
          className="surface"
          title="Pusatkan peta"
          aria-label="Pusatkan peta"
          onClick={() => map && focusPins(map, reports)}
        >
          <Crosshair />
        </button>
        <LocateButton place={place} />
        <div className="surface">
          <button
            aria-label="Perbesar"
            disabled={map?.getZoom() === map?.getMaxZoom()}
            onClick={() => map?.zoomIn()}
          >
            <Plus />
          </button>
          <button
            aria-label="Perkecil"
            disabled={map?.getZoom() === map?.getMinZoom()}
            onClick={() => map?.zoomOut()}
          >
            <Minus />
          </button>
        </div>
      </nav>
    </>
  )
}

function TjPin({ map, slot, point, active, tilt, move }: {
  map: L.Map
  slot: number
  point: L.Point
  active: boolean
  tilt: string
  move: Props['moveTjPin']
}) {
  // Track a screen offset so grabbing the letter keeps the pin tip on its anchor.
  const origin = useRef<L.Point | null>(null)
  return (
    <button
      className="pin tj-pin"
      data-slot={slots[slot]}
      data-active={active}
      aria-label={'Pilih Pin ' + slots[slot] + ' di peta'}
      style={{ left: point.x, top: point.y, '--tilt': tilt } as CSSProperties}
      onMouseDown={e => e.stopPropagation()}
      onTouchStart={e => e.stopPropagation()}
      onClick={e => {
        e.stopPropagation()
        if (!e.detail) move(slot)
      }}
      onPointerDown={e => {
        if (!e.isPrimary || e.button !== 0) return
        origin.current = L.point(e.clientX, e.clientY)
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={e => {
        if (!origin.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return
        const delta = L.point(e.clientX, e.clientY).subtract(origin.current)
        e.currentTarget.style.translate = `${delta.x}px ${delta.y}px`
      }}
      onPointerUp={e => {
        if (!origin.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return
        const delta = L.point(e.clientX, e.clientY).subtract(origin.current)
        const end = map.layerPointToLatLng(point.add(delta))
        move(slot, delta.distanceTo([0, 0]) > 3 ? [end.lng, end.lat] : undefined)
      }}
      onLostPointerCapture={e => {
        origin.current = null
        e.currentTarget.style.translate = ''
      }}
    >
      <span>{slots[slot]}</span>
    </button>
  )
}

function Markers({
  map,
  tj,
  tjIndex,
  tjResults,
  moveTjPin,
  walking,
  reports,
  active,
  network,
  nearest,
  selected,
  modes,
  inspect,
}: Props & { map: L.Map }) {
  useLayoutEffect(() => {
    const labels = map.getPane('markerPane')!.querySelectorAll<HTMLElement>('.station-tag.detail')
    if (!labels.length) return
    const panels = document.querySelectorAll(
      '.layers, .panel header, .sheet, .map-tools, .hint, .credit',
    )
    function checkEdges() {
      const obstacles = Array.from(panels, (el) => el.getBoundingClientRect())
      const bounds = Array.from(labels, (el) => el.getBoundingClientRect())
      labels.forEach((label, i) => {
        const b = bounds[i]
        const clipped =
          b.top < 5 ||
          b.left < 5 ||
          b.right > innerWidth - 5 ||
          b.bottom > innerHeight - 5 ||
          obstacles.some(
            (r) =>
              r.width &&
              b.right > r.left &&
              b.left < r.right &&
              b.bottom > r.top &&
              b.top < r.bottom,
          )
        label.style.visibility = clipped ? 'hidden' : ''
      })
    }
    checkEdges()
    const observer = new ResizeObserver(checkEdges)
    panels.forEach((panel) => observer.observe(panel))
    labels.forEach((label) => observer.observe(label))
    return () => observer.disconnect()
  })
  const report = reports[active]
  const pos = (xy: Position) => map.latLngToLayerPoint(ll(xy))
  const center = report && pos(report.point)
  const pins = reports.flatMap((r, slot) => {
    return r ? [{ slot, pt: pos(r.point) }] : []
  })
  const split = pins.length === 2 && pins[0].pt.distanceTo(pins[1].pt) < 42
  const css = (p: L.Point): CSSProperties => ({ left: p.x, top: p.y })
  const zoom = map.getZoom()
  const stops = network.stations
    .filter((s) => s.properties.modes.some((m) => modes.includes(m)))
    .map((station) => ({
      station,
      pt: pos(station.geometry.coordinates),
      near: report?.nearest.find((item) => item.station === station),
    }))
    .sort(
      (a, b) =>
        Number(!!b.near) - Number(!!a.near) ||
        Number(b.station.properties.is_hub) - Number(a.station.properties.is_hub),
    )
  const boxes = stops.map(({ pt }) => L.bounds(pt.subtract([8, 8]), pt.add([8, 8])))
  for (const gate of nearest[active] ?? []) {
    const pt = pos(gate.coordinates)
    boxes.push(L.bounds(pt.subtract([12, 12]), pt.add([12, 12])))
  }
  const toLayer = (x: number, y: number) => map.containerPointToLayerPoint([x, y])
  const { x: w, y: h } = map.getSize()
  const frame = mobile()
    ? {
        left: 4,
        top: 68,
        right: w - 4,
        bottom: h - (h <= 565 ? 167 : 247),
      }
    : {
        left: w >= 990 ? 380 : 344,
        top: 6,
        right: w - 6,
        bottom: h - 22,
      }
  const available = L.bounds(toLayer(frame.left, frame.top), toLayer(frame.right, frame.bottom))
  const controls = [L.bounds(toLayer(w - 85, frame.bottom - 200), toLayer(w, h))]
  if (!mobile()) controls.push(L.bounds(toLayer(w - 352, 0), toLayer(w, 535)))
  const clear = (box: L.Bounds) =>
    available.contains(box) &&
    !controls.some((b) => b.intersects(box)) &&
    !boxes.some((b) => b.intersects(box))
  for (const { pt } of pins)
    boxes.push(L.bounds(pt.subtract([split ? 48 : 21, 49]), pt.add([split ? 48 : 21, 5])))
  const ringLabel = (origin: L.Point, r: number, meters: number) => {
    const p = [2.24, 2.8, 3.6, 1.45, 0.7, 0, 5]
      .map((angle) => origin.add([r * Math.cos(angle), r * Math.sin(angle)]))
      .find((candidate) => {
        const box = L.bounds(candidate.subtract([24, 10]), candidate.add([24, 10]))
        if (!clear(box)) return false
        boxes.push(box)
        return true
      })
    if (!p) return null
    return (
      <span className="ring-label" data-slot={slots[active]} key={meters} style={{ ...css(p), pointerEvents: 'none' }}>
        {metersText(meters)}
      </span>
    )
  }
  const rings = () =>
    report && center && zoom >= 13.5 &&
    report.buffers.map((circle, i) =>
      ringLabel(center, center.distanceTo(pos(circle.geometry.coordinates[0][0])), radii[i]))

  const tjLabels = () => {
    const result = tjResults?.[active]
    if (!center || !tjIndex || !result) return null
    // Reserve space in winner-first order, independent of the Canvas paint order.
    const pills = tjLinks(tjIndex, result, active).map(({ stop, end, color }) => {
      const target = map.latLngToLayerPoint(end)
      if (center.distanceTo(target) < 55) return null
      const mid = center.add(target).divideBy(2)
      const box = L.bounds(mid.subtract([27, 10]), mid.add([27, 10]))
      if (!clear(box)) return null
      boxes.push(box)
      return (
        <span className="tj-distance" key={stop.stop_id} style={{ ...css(mid), borderColor: color }}>
          {metersText(Math.round(stop.distanceM))}
        </span>
      )
    })
    if (zoom < 13.5) return <>{pills}</>
    // Measure the map scale at the pin's latitude so the badge follows zoom.
    const metersPerPixel = map.distance(
      map.layerPointToLatLng(center), map.layerPointToLatLng(center.add([100, 0])),
    ) / 100
    return <>{pills}{ringLabel(center, tjRadiusM / metersPerPixel, tjRadiusM)}</>
  }
  return (
    <>
      {stops.map(({ station, pt, near }) => {
        const p = station.properties
        const current = selected === station
        const line = p.corridors
          .map((id) => network.lineById.get(id)!)
          .find((l) => modes.includes(l.mode))!
        const detail = !!near && zoom >= 12
        const width = detail
          ? Math.max(
              (mobile() ? 135 : 146) + (near.meters >= 1000 ? 18 : 0),
              p.name.length * 8 + 20,
            )
          : p.name.length * 7 + 9
        const compact = mobile() && h <= 565
        const height = detail ? (compact ? 28 : 50) : 20
        const dx = width / 2 + 14,
          dy = height / 2 + 14
        const dir = center && pt.x <= center.x ? -1 : 1
        const side = center && pt.y < center.y ? -1 : 1
        const options = [
          [dir * dx, 0],
          [0, side * dy],
          [-dir * dx, 0],
          [0, -side * dy],
          [dir * dx, side * dy],
          [-dir * dx, side * dy],
          [dir * dx, -side * dy],
          [-dir * dx, -side * dy],
        ]
        const candidates = options.map(([x, y]) => pt.add([x, y]))
        if (detail && center && available.contains(center)) {
          for (const portion of [0.85, 0.68, 0.5, 0.35, 0.2, 0.1]) {
            const along = center.add(pt.subtract(center).multiplyBy(portion))
            candidates.push(along, along.add([0, dy]), along.subtract([0, dy]))
          }
          // A small viewport can put the station beyond the end of the visible spoke.
          const edge = frame.right - width / 2 - 3
          const anchor = map.layerPointToContainerPoint(pt)
          const x = Math.max(frame.left + width / 2 + 3, Math.min(edge, anchor.x))
          const y = Math.max(frame.top + dy, Math.min(frame.bottom - dy, anchor.y))
          for (const shift of [0, 28, -28, 56, -56, 84, -84, 112, -112]) {
            for (const horizontal of [0, -64, 64, -120, 120]) {
              candidates.push(toLayer(x + horizontal, y + shift))
            }
          }
        }
        const target = candidates.find((t) => {
          const delta = L.point(width / 2 + 2, height / 2 + 2)
          const box = L.bounds(t.subtract(delta), t.add(delta))
          if (!clear(box)) return false
          boxes.push(box)
          return true
        })
        const show = target && (zoom >= 12.75 || p.is_hub || current || detail)
        return (
          <div
            key={p.id}
            className={'stop' + (current ? ' chosen' : '')}
            style={{ ...css(pt), '--rail': colorFor(line) } as CSSProperties}
          >
            <button
              className={'station' + (p.is_hub ? ' hub' : '') + (zoom < 11 ? ' overview' : '')}
              aria-label={'Stasiun ' + p.name}
              tabIndex={available.contains(pt) && !controls.some((b) => b.contains(pt)) ? 0 : -1}
              onClick={(e) => {
                e.stopPropagation()
                if (!e.detail) return inspect(station)
                const where = map.mouseEventToLayerPoint(e.nativeEvent)
                const closest = stops.reduce((a, b) =>
                  a.pt.distanceTo(where) < b.pt.distanceTo(where) ? a : b,
                )
                inspect(closest.station)
              }}
            >
              <span />
            </button>
            {show && (
              <span
                style={css(target.subtract(pt))}
                className={detail ? 'station-tag detail' : 'station-tag'}
              >
                {(!compact || !detail) && <b>{p.name}</b>}
                {detail && (
                  <span>
                    Lurus {metersText(near.meters)} · ~{near.minutes} mnt
                  </span>
                )}
              </span>
            )}
          </div>
        )
      })}
      {tj ? tjLabels() : !!modes.length && !walking && rings()}
      {pins.map(({ slot, pt }, i) => {
        const tilt = split
          ? pt.x < pins[1 - i].pt.x || (pt.x === pins[1 - i].pt.x && !i) ? '-51deg' : '51deg'
          : '0deg'
        if (tj) return <TjPin key={slot} map={map} slot={slot} point={pt}
          active={active === slot} tilt={tilt} move={moveTjPin} />
        return (
          <div key={slot} className="pin" data-slot={slots[slot]} data-active={active === slot}
            style={{ ...css(pt), '--tilt': tilt } as CSSProperties}>
            <span>{slots[slot]}</span>
          </div>
        )
      })}
    </>
  )
}
