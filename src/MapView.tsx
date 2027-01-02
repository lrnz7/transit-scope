import { metersText } from './lib/distance'
import type { GateGroup } from './lib/gateDisplay'
import { pinLayout } from './lib/pinLayout'
import { labelWidth, selectedPosition, visibleLabels } from './lib/mapLabels'
import { Component, lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ComponentProps } from 'react'
import { createPortal } from 'react-dom'
import { CornersOut, Crosshair, Minus, Plus } from '@phosphor-icons/react'
import L from 'leaflet'
import type { Position } from 'geojson'
import { attachBase, type Base } from './lib/basemap'
import { MAP_BOUNDS } from './lib/geocoding'
import { BusLayer, type BusView } from './BusLayer'
import { gateLabel, slots } from './lib/saw'
import { RoadLayer, type RoadLayers } from './Roads'
import type { LoadedAdminLayer } from './AdminControl'
import { tjRadiusM } from './lib/tj'
import { createPinLayers, tjLinks, type PinLayerProps } from './lib/pinLayers'
import { classifyCoverage } from './lib/coverage'
import { LocateButton } from './LocateButton'
import { Hotspot } from './Hotspot'
import { edgePan } from './lib/edgePan'
import type { Network, Station } from './lib/network'
import type { PlanFilters, PlanState } from './lib/planned'
import { colorFor } from './lib/railColors'
import { radii, type Report } from './lib/scoring'

class PlanBoundary extends Component<ComponentProps<typeof import('./JutpiLayer').default>> {
  // Retry mounts a fresh lazy component so a rejected import is not reused.
  Layer = lazy(() => import('./JutpiLayer'))
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch() { this.props.report({ status: 'error', visibleCount: 0 }) }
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

const mobile = () => window.innerWidth < 760
const mapPanels = '.layers, .layer-list, .panel header, .sheet, .results, .map-tools, .hint, .credit, .region-notice, .save-address'
const panelRects = new Map<Element, DOMRect>()
function panelRect(el: Element) {
  const cached = panelRects.get(el)
  if (cached) return cached
  if (!panelRects.size) requestAnimationFrame(() => panelRects.clear())
  const rect = el.getBoundingClientRect()
  panelRects.set(el, rect)
  return rect
}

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

export type MapNavigation = { point: Position; fly: boolean } | { fitPins: true } | 'reset' | null

interface Props extends RoadLayers, PinLayerProps {
  railLabels: boolean
  closeStation: () => void
  gateGroups?: GateGroup[][]
  admin?: LoadedAdminLayer
  dismissHighlight?: () => void
  adminPoints: (Position | null)[]
  onDetailChange: (detailed: boolean) => void
  tj: boolean
  picking: boolean
  showTjStops: boolean
  moveTjPin: (slot: number, point?: Position) => void
  hotspot: boolean
  bus?: BusView
  closeRoute?: () => void
  planned: PlanFilters | null
  onPlanState: (state: PlanState) => void
  planAttempt: number
  makeSpace: () => void
  network: Network
  base: Base
  navigation: MapNavigation
  comparing: boolean
  selected: Station | null
  place: (point: Position, fly?: boolean) => boolean
  inspect: (station: Station) => void
}

export function MapView(props: Props) {
  const { railLabels, closeStation } = props
  const { base, navigation, comparing, network, reports, active, selected, modes, place, picking, dismissHighlight } = props
  const lastNavigation = useRef<Props['navigation']>(null)
  const element = useRef<HTMLDivElement>(null)
  const scale = useRef<HTMLSpanElement>(null)
  const railPaths = useRef(new Map<L.Polyline, string>())
  const resetBus = useRef<(() => void) | null>(null)
  const futureHit = useRef<((event: L.LeafletMouseEvent) => boolean) | null>(null)
  const tollHit = useRef<((event: L.LeafletMouseEvent) => boolean) | null>(null)
  const planHit = useRef<((event: L.LeafletMouseEvent) => boolean) | null>(null)
  const [map, setMap] = useState<L.Map>()
  const { tjIndex, tjResults, nearbyTj, walking, allZones, nearest } = props
  const tjStops = props.showTjStops ? tjIndex : null
  const tjHit = useRef<((event: L.LeafletMouseEvent) => boolean) | null>(null)
  const pinLayers = useMemo(() => map && createPinLayers(map), [map])
  useLayoutEffect(() => () => pinLayers?.clear(), [pinLayers])
  useLayoutEffect(() => {
    if (!map || !pinLayers) return
    const targets = pinLayers.update({
      reports, active, modes: props.tj ? [] : modes, nearest, walking, allZones, tjIndex, tjResults, nearbyTj,
    })
    if (!targets.length) return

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
      label.textContent = `Pin ${slots[hit.slot]} · ${hit.stop.stop_name} · ${metersText(Math.round(hit.stop.distanceM))}` +
        (hit.outside ? ' · Di luar 1,2 km' : '')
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
    }
  }, [map, pinLayers, reports, active, modes, nearest, walking, allZones, tjIndex, tjResults, nearbyTj, props.tj])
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
      maxBounds: MAP_BOUNDS,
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
      if (picking) place([e.latlng.lng, e.latlng.lat])
      else if (selected) closeStation()
      else if (resetBus.current) resetBus.current()
      else if (props.closeRoute) props.closeRoute()
      else if (!tjHit.current?.(e) && !planHit.current?.(e) && !tollHit.current?.(e) &&
        !futureHit.current?.(e)) {
        if (dismissHighlight) dismissHighlight()
        else place([e.latlng.lng, e.latlng.lat])
      }
    }
    map.on('click', drop)
    return () => {
      map.off('click', drop)
    }
  }, [map, place, picking, selected, closeStation, dismissHighlight, props.closeRoute])
  useEffect(() => {
    if (map && selected)
      focusPoint(map, selected.geometry.coordinates, Math.max(homeZoom(), map.getZoom()))
  }, [map, selected])
  useEffect(() => {
    if (!map || selected || props.closeRoute) return
    if (navigation && lastNavigation.current !== navigation) {
      if (navigation === 'reset') resetView(map)
      else if ('fitPins' in navigation) focusPins(map, reports)
      else if (navigation.fly) focusPoint(map, navigation.point, 15)
      else map.panTo(ll(navigation.point), { animate: motion(), duration: 0.45 })
    } else if (reports.some(Boolean)) focusPins(map, reports)
    lastNavigation.current = navigation
  }, [map, reports, selected, navigation, comparing])
  useEffect(() => {
    if (!map || !modes.length || !railLabels || selected || picking) return
    const label = document.createElement('span')
    const tip = L.tooltip({ className: 'rail-tooltip' }).setContent(label)
    let timeout: number | undefined
    let frame = 0
    function hide() {
      cancelAnimationFrame(frame)
      clearTimeout(timeout)
      tip.remove()
    }
    function hover(event: L.LeafletMouseEvent) {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => show(event))
    }
    function show(event: L.LeafletMouseEvent) {
      cancelAnimationFrame(frame)
      if (event.originalEvent.buttons || resetBus.current ||
        (event.originalEvent.target instanceof Element && event.originalEvent.target.closest('.station'))) return hide()
      const names = new Set<string>()
      const radius = event.type === 'click' ? 10 : 5
      for (const [path, name] of railPaths.current) {
        const point = path.closestLayerPoint(event.layerPoint)
        if (point && point.distanceTo(event.layerPoint) <= radius) names.add(name)
      }
      if (!names.size) return hide()
      clearTimeout(timeout)
      const text = [...names].join(' · ')
      if (label.textContent !== text) label.textContent = text
      const obstacles = [...document.querySelectorAll(mapPanels + ', .station-tag, .ring-label, .pin')]
        .filter(el => getComputedStyle(el).visibility === 'visible')
        .map(el => el.matches(mapPanels) ? panelRect(el) : el.getBoundingClientRect())
      const fits = (['right', 'left', 'top', 'bottom'] as const).some(direction => {
        tip.options.direction = direction
        tip.setLatLng(event.latlng).addTo(event.target)
        return visibleLabels([tip.getElement()!.getBoundingClientRect()], obstacles, innerWidth, innerHeight)[0]
      })
      if (!fits) return hide()
      if (event.type === 'click') timeout = window.setTimeout(hide, 2400)
    }
    const events = { mousemove: hover, click: show, mouseout: hide, movestart: hide, zoomstart: hide }
    map.on(events)
    return () => {
      map.off(events)
      hide()
    }
  }, [map, modes, railLabels, selected, picking])
  const detailed = map && map.getZoom() >= 13
  const { onDetailChange } = props
  useEffect(() => onDetailChange(!!detailed), [detailed, onDetailChange])
  useLayoutEffect(() => {
    if (!map || !modes.length) return
    const group = L.layerGroup().addTo(map)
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
    return () => {
      paths.clear()
      group.remove()
    }
  }, [map, network, modes, detailed])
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
      {map && props.admin && <props.admin.Layer osm={base === 'osm'} map={map} data={props.admin.data}
        enabled={props.admin.enabled} highlight={props.admin.highlight} points={props.adminPoints} />}
      {map && props.planned && (
        <PlanBoundary key={props.planAttempt} map={map} report={props.onPlanState}
          makeSpace={props.makeSpace} filters={props.planned} hit={planHit} />
      )}
      {map && <RoadLayer map={map} gates={props.gates} roads={props.roads}
        zoom={map.getZoom()} tollOnly={props.tollOnly}
        futureRoads={props.futureRoads} futureHit={futureHit}
        motorway={props.motorway} ramps={detailed ? props.ramps : undefined} hit={tollHit} />}
      {map && props.bus && <BusLayer map={map} {...props.bus} reset={resetBus} />}
      {map && createPortal(<Markers {...props} map={map} />, map.getPane('markerPane')!)}
      <div className="credit">
        <span className="map-author">
          <span className="scale-bar" ref={scale} />© Lorenzo Calvin (2027)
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

function TjPin({ map, slot, point, active, tilt, stem, move }: {
  map: L.Map
  slot: number
  point: L.Point
  active: boolean
  tilt: string
  stem: number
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
      style={{ left: point.x, top: point.y, '--tilt': tilt, '--stem': stem + 'px' } as CSSProperties}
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
  railLabels,
  tj,
  tjIndex,
  tjResults,
  moveTjPin,
  walking,
  reports,
  active,
  network,
  nearest,
  gateGroups,
  gates,
  selected,
  modes,
  inspect,
}: Props & { map: L.Map }) {
  const measure = useRef(() => { })
  const observer = useRef<ResizeObserver | null>(null)
  const observed = useRef(new Set<Element>())
  useLayoutEffect(() => {
    observer.current = new ResizeObserver(() => measure.current())
    const sheet = document.querySelector('.sheet')
    const recheck = () => measure.current()
    sheet?.addEventListener('transitionend', recheck)
    return () => {
      sheet?.removeEventListener('transitionend', recheck)
      observer.current?.disconnect()
      observed.current.clear()
    }
  }, [])
  useLayoutEffect(() => {
    const pane = map.getPane('markerPane')!
    const chosen = pane.querySelector<HTMLElement>('.chosen .station-tag')
    const labels = [...pane.querySelectorAll<HTMLElement>('.station-tag, .ring-label')].filter(el => el !== chosen)
    const panels = document.querySelectorAll(mapPanels)
    function checkEdges() {
      if ((!chosen && !labels.length) || pane.classList.contains('moving')) return
      const obstacles = Array.from(panels, panelRect)
      const origin = map.layerPointToContainerPoint([0, 0])
      for (const box of markerBoxes) {
        const { x: left, y: top } = box.min!.add(origin)
        const { x: right, y: bottom } = box.max!.add(origin)
        obstacles.push(new DOMRect(left, top, right - left, bottom - top))
      }
      const bounds = Array.from(labels, (el) => el.getBoundingClientRect())
      if (chosen) {
        const button = chosen.parentElement!.getBoundingClientRect()
        const x = button.left + button.width / 2
        const y = button.top + button.height / 2
        const size = chosen.getBoundingClientRect()
        const box = selectedPosition(x, y, size, obstacles, innerWidth, innerHeight)
        chosen.style.visibility = box ? '' : 'hidden'
        if (box) {
          chosen.style.translate = `${box.left + size.width / 2 - x}px ${box.top + size.height / 2 - y}px`
          obstacles.push(new DOMRect(box.left, box.top, size.width, size.height))
        }
      }
      const visible = visibleLabels(bounds, obstacles, innerWidth, innerHeight)
      labels.forEach((label, i) => {
        label.style.visibility = visible[i] ? '' : 'hidden'
      })
    }
    checkEdges()
    measure.current = checkEdges
    const current = observer.current!
    const next = new Set<Element>(chosen || labels.length ? [...panels, ...labels] : [])
    if (chosen) next.add(chosen)
    for (const el of observed.current) if (!next.has(el)) current.unobserve(el)
    for (const el of next) if (!observed.current.has(el)) current.observe(el)
    observed.current = next
  })
  const report = reports[active]
  const distant = report && classifyCoverage(report.point) === 'distant_land'
  const pos = (xy: Position) => map.latLngToLayerPoint(ll(xy))
  const center = report && pos(report.point)
  const pins = reports.flatMap((r, slot) => {
    return r ? [{ id: r.id, slot, pt: pos(r.point) }] : []
  })
  const layout = pinLayout(pins.map(pin => pin.pt))
  const css = (p: L.Point): CSSProperties => ({ left: p.x, top: p.y })
  const zoom = map.getZoom()
  const compact = mobile()
  const stops = network.stations
    .filter((s) => s.properties.modes.some((m) => modes.includes(m)))
    .map((station) => ({
      station,
      pt: pos(station.geometry.coordinates),
      current: selected === station,
      near: report?.nearest.find((item) => item.station === station),
    }))
    .sort(
      (a, b) =>
        Number(b.current) - Number(a.current) ||
        (a.near?.meters ?? Number.MAX_VALUE) - (b.near?.meters ?? Number.MAX_VALUE) ||
        Number(b.station.properties.is_hub) - Number(a.station.properties.is_hub),
    )
  const boxes = stops.map(({ pt }) => L.bounds(pt.subtract([8, 8]), pt.add([8, 8])))
  for (const gate of nearest.flat()) {
    const pt = pos(gate.coordinates)
    boxes.push(L.bounds(pt.subtract([12, 12]), pt.add([12, 12])))
  }
  const viewport = gates && zoom >= 13 ? map.getBounds() : null
  const visibleGates = viewport && gates ? gates.filter(g => viewport.contains(ll(g.geometry.coordinates))) : []
  for (const gate of visibleGates) {
    const pt = pos(gate.geometry.coordinates)
    boxes.push(L.bounds(pt.subtract([10, 10]), pt.add([10, 10])))
  }
  const toLayer = (x: number, y: number) => map.containerPointToLayerPoint([x, y])
  const { x: w, y: h } = map.getSize()
  const frame = mobile()
    ? {
      left: 4,
      top: 68,
      right: w - 4,
      bottom: h - (selected ? 188 : h <= 565 ? 167 : 247),
    }
    : {
      left: w >= 990 ? 380 : 344,
      top: 6,
      right: w - 6,
      bottom: h - 22,
    }
  const available = L.bounds(toLayer(frame.left, frame.top), toLayer(frame.right, frame.bottom))
  const controls = [L.bounds(toLayer(w - 85, frame.bottom - 200), toLayer(w, h))]
  if (w >= 970) controls.push(L.bounds(toLayer(w - 352, 0), toLayer(w, 535)))
  else if (!mobile()) controls.push(L.bounds(toLayer(w - 208, 0), toLayer(w, 76)))
  const clear = (box: L.Bounds) =>
    available.contains(box) &&
    !controls.some((b) => b.intersects(box)) &&
    !boxes.some((b) => b.intersects(box))
  for (const { center: { x, y } } of layout)
    boxes.push(L.bounds([x - 22, y - 22], [x + 22, y + 22]))
  const markerBoxes = boxes.slice()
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
  function placeLabel(pt: L.Point, width: number, height: number, alongLine: boolean, gap = 14) {
    const dx = width / 2 + gap,
      dy = height / 2 + gap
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
    if (alongLine && center && available.contains(center)) {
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
        if (mobile())
          candidates.push(toLayer(frame.left + width / 2 + 6, y + shift))
      }
    }
    return candidates.find((t) => {
      const delta = L.point(width / 2 + 2, height / 2 + 2)
      const box = L.bounds(t.subtract(delta), t.add(delta))
      if (!clear(box)) return false
      boxes.push(box)
      return true
    })
  }

  const labeled: L.Point[] = []
  // Pin reports keep their distance callout even when the gate overlay is off.
  const groups = (!gates || zoom >= 13) && report ? gateGroups?.[active] : undefined
  const gateLabels = groups?.map(({ name, road, accesses, start }) => {
    const { coordinates, meters } = accesses[0]
    const pt = pos(coordinates)
    if (viewport && !viewport.contains(ll(coordinates))) return null
    const first = start === 0
    if (!road && ((!first && !available.contains(pt)) || labeled.some(other => other.distanceTo(pt) < 40))) return null
    const nameWidth = labelWidth(name, 12)
    const width = road ? (compact ? 146 : 182) : compact ? 120 : Math.min(216, Math.max(124, nameWidth))
    const height = road ? 72 : 15 * (1 + Math.ceil(nameWidth / width))
    const target = placeLabel(pt, width, height, first || !!road, 16)
    if (!target) return null
    labeled.push(pt)
    return (
      <span className="station-tag gate-tag" key={start} style={{ ...css(target), maxWidth: width }}>
        <b>{name}</b>
        {road && <span className="block">{road}</span>}
        {accesses.length > 1 ? '2 akses · ' + accesses.map(a => metersText(a.meters)).join(' / ')
          : metersText(meters) + ' garis lurus'}
      </span>
    )
  })
  return (
    <>
      {gateLabels}
      {!gateLabels?.some(Boolean) && visibleGates.map(({ properties, geometry }) => {
        const pt = pos(geometry.coordinates)
        if (!available.contains(pt) || labeled.some(other => other.distanceTo(pt) < 40)) return null
        const name = gateLabel(properties.name, properties.highway_name)
        const width = labelWidth(name, 12)
        const limit = compact ? 120 : 216
        const target = placeLabel(pt, Math.min(limit, width), 15 * Math.ceil(width / limit), false, 16)
        if (!target) return null
        labeled.push(pt)
        return <span className="station-tag gate-tag" key={properties.id} style={{ ...css(target), maxWidth: limit }}>
          <b>{name}</b>
        </span>
      })}
      {stops.map(({ station, pt, near, current }) => {
        const p = station.properties
        const line = p.corridors
          .map((id) => network.lineById.get(id)!)
          .find((l) => modes.includes(l.mode))!
        const detail = !selected && !!near && zoom >= 12
        const eligible = railLabels && (current || detail || (available.contains(pt) &&
          (p.is_hub || zoom >= (compact ? 13.5 : 12.75))))
        const nameWidth = eligible ? labelWidth(p.name, detail && compact ? 12 : 13,
          !detail && !current && !p.is_hub ? 550 : 700) : 0
        const width = detail
          ? Math.max((compact ? 112 : 146) + (near.meters >= 1000 ? 18 : 0),
            Math.max(nameWidth, p.name.length * (compact ? 7 : 8)) + (compact ? 16 : 20))
          : nameWidth + 9
        const height = detail ? (compact ? 44 : 50) : 20
        const target = eligible && (current ? pt : placeLabel(pt, width, height, detail))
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
                if (!e.detail || (e.target as Element).closest('.station-tag')) {
                  e.stopPropagation()
                  return inspect(station)
                }
                const where = map.mouseEventToLayerPoint(e.nativeEvent)
                const closest = stops.reduce((a, b) =>
                  a.pt.distanceTo(where) < b.pt.distanceTo(where) ? a : b,
                )
                // Let Leaflet handle taps outside the visible dot on dense overview maps.
                if (zoom < 13 && closest.pt.distanceTo(where) > 10) return
                e.stopPropagation()
                inspect(closest.station)
              }}
            >
              <span className="station-dot" />
              {target && (
                <span
                  key={current ? 'chosen' : 'normal'}
                  style={css(target.subtract(pt).add([22, 22]))}
                  className={detail ? 'station-tag detail' : 'station-tag'}
                >
                  <b>{p.name}</b>
                  {detail && (
                    <span title={distant ? undefined : 'Sekitar ' + near.minutes + ' menit jika jalurnya langsung'}>
                      {metersText(near.meters)} garis lurus
                    </span>
                  )}
                </span>
              )}
            </button>
          </div>
        )
      })}
      {tj ? tjLabels() : railLabels && !!modes.length && !walking && rings()}
      {pins.map(({ id, slot, pt }, i) => {
        const { tilt, stem } = layout[i]
        if (tj) return <TjPin key={id} map={map} slot={slot} point={pt}
          active={active === slot} tilt={tilt} stem={stem} move={moveTjPin} />
        return (
          <div key={id} className="pin" data-slot={slots[slot]} data-active={active === slot}
            style={{ ...css(pt), '--tilt': tilt, '--stem': stem + 'px' } as CSSProperties}>
            <span>{slots[slot]}</span>
          </div>
        )
      })}
    </>
  )
}
