import { useEffect, useLayoutEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import L from 'leaflet'
import type { Feature, LineString, Point } from 'geojson'
import { ModeIcon } from './ModeIcon'

type Route = {
  route_id: string
  route_short_name: string
  route_long_name: string
  route_color: string
}
type Stop = { stop_name: string; route_ids: string[] }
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

export function BusLayer({ map }: { map: L.Map }) {
  const [selection, select] = useState<Selection>()
  const [failed, setFailed] = useState(false)
  const [content] = useState(() => document.createElement('div'))

  useEffect(() => {
    const controller = new AbortController()
    const group = L.layerGroup()
    async function load() {
      const [lines, stops] = await Promise.all([
        read<Feature<LineString, Route & { other_routes?: Route[] }>>('routes', controller.signal),
        read<Feature<Point, Stop>>('stops', controller.signal),
      ])
      if (controller.signal.aborted) return
      const index = new Map<string, Route>()
      for (const { geometry, properties } of lines) {
        const routes = [properties, ...(properties.other_routes ?? [])]
        for (const route of routes) index.set(route.route_id, route)
        L.polyline(L.GeoJSON.coordsToLatLngs(geometry.coordinates), {
          color: color(properties),
          weight: 4,
          opacity: 0.8,
          bubblingMouseEvents: false,
        })
          .on('click', (e) => select({ at: e.latlng, routes }))
          .addTo(group)
      }
      for (const { geometry, properties } of stops) {
        const routes = properties.route_ids.flatMap((id) => index.get(id) ?? [])
        const [lon, lat] = geometry.coordinates
        const at = L.latLng(lat, lon)
        L.circleMarker(at, {
          radius: 5,
          color: color(routes[0]),
          weight: 2,
          fillColor: '#fff',
          fillOpacity: 1,
          bubblingMouseEvents: false,
        })
          .on('click', () => select({ at, routes, stop: properties.stop_name }))
          .addTo(group)
      }
      group.addTo(map)
    }
    load().catch(() => {
      if (!controller.signal.aborted) setFailed(true)
    })
    return () => {
      controller.abort()
      group.remove()
    }
  }, [map])

  useLayoutEffect(() => {
    if (!selection) return
    const mobile = innerWidth < 760
    const popup = L.popup({
      maxWidth: mobile ? Math.min(220, innerWidth - 120) : 220,
      maxHeight: 180,
      autoPanPaddingTopLeft: mobile ? [6, 70] : [innerWidth >= 990 ? 390 : 350, 12],
      autoPanPaddingBottomRight: [66, mobile ? 250 : 24],
    })
      .setLatLng(selection.at)
      .setContent(content)
      .openOn(map)
    return () => {
      popup.remove()
    }
  }, [map, selection, content])

  if (failed)
    return (
      <div className="credit" role="alert">
        Data bus gagal dimuat.
      </div>
    )
  if (!selection) return null
  return createPortal(
    <>
      <strong>{selection.stop ?? 'Rute bus'}</strong>
      {!selection.routes.length && <div>Rute halte belum diketahui.</div>}
      {selection.routes.map((route) => (
        <div className="bus-route" key={route.route_id}>
          <ModeIcon line={{ id: 'bus', mode: 'bus', color: color(route) }} />
          {[route.route_short_name || route.route_id, route.route_long_name]
            .filter(Boolean)
            .join(' · ')}
        </div>
      ))}
    </>,
    content,
  )
}
