import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { CornersOut, Crosshair, Minus, Plus, PersonSimpleWalk } from '@phosphor-icons/react'
import L from 'leaflet'
import type { Position } from 'geojson'
import { attachBase, type Base } from './lib/basemap'
import type { Network, Station } from './lib/network'
import { colorFor } from './lib/railColors'
import { radii, type Report } from './lib/scoring'

export const initialPoint = [106.8187, -6.2066]
const ll = ([x, y]: Position) => L.latLng(y, x)
export const metersText = (n: number) => n.toLocaleString('id-ID') + ' m'
const mobile = () => window.innerWidth < 760
const homeZoom = () => (mobile() ? 14 : window.innerHeight < 700 ? 14 : 14.5)

function focusPoint(map: L.Map, point: Position, zoom = homeZoom()) {
  const offset = mobile()
    ? [0, -Math.min(84, innerHeight * 0.095)]
    : [Math.min(160, innerWidth * 0.14), 0]
  map.setView(
    map.unproject(map.project(ll(point), zoom).subtract(L.point(offset[0], offset[1])), zoom),
    zoom,
    { animate: false },
  )
}

interface Props {
  network: Network
  base: Base | null
  report: Report | null
  selected: Station | null
  modes: string[]
  place: (point: Position) => void
  inspect: (station: Station) => void
}

export function MapView(props: Props) {
  const { base, network, report, selected, modes, place } = props
  const element = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<L.Map>()
  const [, refresh] = useState(0)
  useLayoutEffect(() => {
    const view = L.map(element.current!, {
      preferCanvas: true,
      zoomControl: false,
      attributionControl: false,
      zoomSnap: 0.25,
      minZoom: 10,
      maxZoom: 17,
      doubleClickZoom: false,
      zoomAnimation: false,
      fadeAnimation: false,
      markerZoomAnimation: false,
      maxBounds: L.latLngBounds(network.stations.map((s) => ll(s.geometry.coordinates))).pad(0.55),
    })
    focusPoint(view, initialPoint)
    view.on('moveend', () => refresh((n) => n + 1))
    L.control.scale({ imperial: false, maxWidth: 100 }).addTo(view)
    setMap(view)
    return () => {
      view.remove()
    }
  }, [network])
  useEffect(() => {
    if (map && base) return attachBase(map, base)
  }, [map, base, modes])
  useEffect(() => {
    if (!map) return
    const drop = (e: L.LeafletMouseEvent) => place([e.latlng.lng, e.latlng.lat])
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
    if (map && report && !selected) focusPoint(map, report.point, Math.max(homeZoom(), map.getZoom()))
  }, [map, report?.point, selected])
  useLayoutEffect(() => {
    if (!map) return
    const group = L.layerGroup().addTo(map)
    report?.buffers.forEach((buffer, i) => {
      L.geoJSON(buffer, {
        interactive: false,
        style: {
          color: '#2568ed',
          opacity: 0.83 - i * 0.12,
          weight: 1.6,
          fillOpacity: [0.11, 0.08, 0.06][i],
          dashArray: i === 2 ? '6 5' : undefined,
        },
      }).addTo(group)
    })
    const routes = network.lines.filter((l) => modes.includes(l.properties.mode))
    const stroke = map.getZoom() >= 13 ? 5 : 3.5
    for (const line of routes) {
      L.geoJSON(line, { interactive: false, style: { color: '#fff', weight: stroke + 3 } }).addTo(group)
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
      const style = { color: colorFor(properties), weight: stroke, interactive: false }
      if (count > 1) L.polyline(coords.slice(0, count), { ...style, dashArray: '10 14' }).addTo(group)
      L.polyline(coords.slice(Math.max(0, count - 1)), style).addTo(group)
    }
    report?.nearest.forEach(({ station }) => {
      const ends = [ll(report.point), ll(station.geometry.coordinates)]
      L.polyline(ends, { color: '#fff', weight: 4, interactive: false }).addTo(group)
      L.polyline(ends, { color: '#154cb7', weight: 2.4, dashArray: '5 6', interactive: false }).addTo(
        group,
      )
    })
    return () => {
      group.remove()
    }
  }, [map, network, report, modes, map?.getZoom()])
  const overview = () => {
    if (!map) return
    const points = network.stations.filter((s) => s.properties.modes.some((m) => modes.includes(m)))
    if (!points.length) return focusPoint(map, initialPoint)
    map.fitBounds(L.latLngBounds(points.map((s) => ll(s.geometry.coordinates))), {
      paddingTopLeft: mobile() ? [24, 100] : [375, 45],
      paddingBottomRight: mobile() ? [24, 210] : [80, 55],
      animate: false,
    })
  }
  return (
    <>
      <div
        ref={element}
        className="map"
        aria-label="Peta jaringan rel. Gunakan panah, lalu Enter untuk menaruh Pin A di tengah peta."
        onKeyDown={(e) => {
          if (map && e.key === 'Enter' && e.target === element.current) {
            const center = map.getCenter()
            place([center.lng, center.lat])
          }
        }}
      />
      {map && createPortal(<Markers {...props} map={map} />, map.getPane('markerPane')!)}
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
          onClick={() => map && focusPoint(map, report?.point ?? initialPoint)}
        >
          <Crosshair />
        </button>
        <div className="surface">
          <button aria-label="Perbesar" disabled={map?.getZoom() === 17} onClick={() => map?.zoomIn()}>
            <Plus />
          </button>
          <button aria-label="Perkecil" disabled={map?.getZoom() === 10} onClick={() => map?.zoomOut()}>
            <Minus />
          </button>
        </div>
      </nav>
    </>
  )
}

function Markers({ map, report, network, selected, modes, inspect }: Props & { map: L.Map }) {
  const pos = (xy: Position) => map.latLngToLayerPoint(ll(xy))
  const center = report && pos(report.point)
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
  const toLayer = (x: number, y: number) => map.containerPointToLayerPoint([x, y])
  const { x: w, y: h } = map.getSize()
  const frame = mobile()
    ? {
        left: 4,
        top: 68,
        right: w - 4,
        bottom: h - (h <= 565 ? 148 : 205),
      }
    : {
        left: w >= 990 ? 380 : 344,
        top: 6,
        right: w - 6,
        bottom: h - 22,
      }
  const available = L.bounds(toLayer(frame.left, frame.top), toLayer(frame.right, frame.bottom))
  const controls = [L.bounds(toLayer(w - 85, frame.bottom - 200), toLayer(w, h))]
  if (!mobile()) controls.push(L.bounds(toLayer(w - 250, 0), toLayer(w, 280)))
  const clear = (box: L.Bounds) =>
    available.contains(box) &&
    !controls.some((b) => b.intersects(box)) &&
    !boxes.some((b) => b.intersects(box))
  if (center) boxes.push(L.bounds(center.subtract([21, 49]), center.add([21, 5])))
  const rings = () =>
    report &&
    center &&
    zoom >= 13.5 &&
    report.buffers.map((circle, i) => {
      const r = center.distanceTo(pos(circle.geometry.coordinates[0][0]))
      const p = [2.24, 2.8, 3.6, 1.45, 0.7, 0, 5]
        .map((angle) => center.add([r * Math.cos(angle), r * Math.sin(angle)]))
        .find((candidate) => {
          const box = L.bounds(candidate.subtract([24, 10]), candidate.add([24, 10]))
          if (!clear(box)) return false
          boxes.push(box)
          return true
        })
      if (!p) return null
      return (
        <span className="ring-label" key={i} style={css(p)}>
          {metersText(radii[i])}
        </span>
      )
    })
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
          ? Math.max((mobile() ? 110 : 118) + (near.meters >= 1000 ? 18 : 0), p.name.length * 8 + 20)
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
              className={'station' + (p.is_hub ? ' hub' : '')}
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
                style={{ ...css(target.subtract(pt)), maxWidth: width }}
                className={detail ? 'station-tag detail' : 'station-tag'}
              >
                {(!compact || !detail) && <b>{p.name}</b>}
                {detail && (
                  <span>
                    {metersText(near.meters)} · <PersonSimpleWalk size={14} weight="bold" />{' '}
                    {near.minutes} mnt
                  </span>
                )}
              </span>
            )}
          </div>
        )
      })}
      {rings()}
      {center && (
        <div className="pin" style={css(center)}>
          <span>A</span>
        </div>
      )}
    </>
  )
}
