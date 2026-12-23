import { useEffect, useState } from 'react'
import L from 'leaflet'
import { loadPlanned, visibleProposal, type PlanFilters, type Proposal } from './lib/planned'

const dash: Record<string, string> = { M: '10 5', DT: '2 5', LT: '12 4 2 4', LB: '4 5' }
const pale = new Set(['BT','TB','LW','PG','DC','TC'])

function popup(items: Proposal[]) {
  const div = document.createElement('div')
  div.className = 'jutpi-popup'
  for (const {properties:p} of items) {
    const title = document.createElement('strong')
    title.textContent = p.stops.map(s => s.nama).join(' – ')
    div.append(title)
    const lines = [
      p.stops.map(s => s.id + ' (PDF ' + s.kode_pdf + ')').join(' → '),
      p.tier ? 'Tier ' + p.tier : 'Cek / Parsial',
      'source_type: ' + p.source_type,
      'verified: ' + String(p.verified),
      p.source,
      ...(p.defaultOff ? ['Cek / Parsial · ' + p.flags.join(', ')] : []),
      ...p.notes,
    ]
    for (const text of lines) {
      const row = document.createElement('div')
      row.textContent = text
      div.append(row)
    }
    if (p.needsCheck) {
      const warning = document.createElement('b')
      warning.textContent = 'Perlu diperiksa · ' + p.flags.join(', ')
      div.append(warning)
    }
  }
  return div
}

function depokOffset(map: L.Map, track: L.LatLng[], side: number) {
  const [start,end] = track.map(point => map.project(point))
  const delta = end.subtract(start)
  const length = start.distanceTo(end)
  if (!length) return track
  const shift = L.point(-delta.y, delta.x).multiplyBy(side * Math.min(3, length / 6) / length)
  const along = (fraction: number) => map.unproject(start.add(delta.multiplyBy(fraction)).add(shift))
  return [track[0], along(0.18), along(0.82), track[1]]
}

export default function JutpiLayer({map,onError,filters}: {
  map: L.Map
  onError: (error: boolean) => void
  filters: PlanFilters
}) {
  const [features, setFeatures] = useState<Proposal[]>([])
  useEffect(() => {
    const controller = new AbortController()
    onError(false)
    loadPlanned(controller.signal).then(data => {
      if (!controller.signal.aborted) setFeatures(data)
    }).catch(() => {
      if (!controller.signal.aborted) onError(true)
    })
    return () => controller.abort()
  }, [onError])

  useEffect(() => {
    if (!features.length) return
    const pane = map.getPane('jutpi') ?? map.createPane('jutpi')
    pane.style.zIndex = '610'
    const renderer = L.svg({pane:'jutpi'})
    const group = L.layerGroup().addTo(map)
    const points = new Map<string,Proposal[]>()
    const style = {renderer, pane:'jutpi', bubblingMouseEvents:false}
    const mobile = innerWidth < 760
    const bottom = mobile ? Math.max(52, innerHeight - (document.querySelector('.sheet')?.getBoundingClientRect().top ?? innerHeight) + 8) : 24
    const options: L.PopupOptions = {
      maxWidth: Math.min(255,innerWidth - 122),
      maxHeight: Math.max(120, Math.min(340,innerHeight - bottom - (mobile ? 155 : 76))),
      autoPanPaddingTopLeft: mobile ? [8,76] : [350,16],
      autoPanPaddingBottomRight: [52,bottom],
    }
    const onZoom: (() => void)[] = []
    for (const item of features) {
      if (!visibleProposal(item,filters)) continue
      const {geometry,properties:p} = item
      if (geometry.type === 'Point') {
        const key = [p.stops[0].simpul,...geometry.coordinates].join('|')
        const shared = points.get(key) ?? []
        shared.push(item)
        points.set(key,shared)
        continue
      }
      const track = geometry.coordinates.map(([x,y]) => L.latLng(y,x))
      const dashArray = dash[p.line] ?? '7 5'
      const optionsLine = {...style, dashArray, lineCap:'butt' as const, smoothFactor:0}
      const casing = L.polyline(track,{...optionsLine,interactive:false,weight:5,
        color:pale.has(p.line) ? '#27374a' : '#fff'}).addTo(group)
      const route = L.polyline(track,{...optionsLine,color:p.hex,weight:3,className:'jutpi-'+p.line})
        .bindPopup(() => popup([item]),options).addTo(group)
      if (p.key === 'DC-02>DC-03' || p.key === 'DT-02>DT-03') {
        onZoom.push(() => {
          const shifted = depokOffset(map,track,p.line === 'DC' ? 1 : -1)
          casing.setLatLngs(shifted)
          route.setLatLngs(shifted)
        })
      }
    }
    for (const items of points.values()) {
      const {geometry,properties:p} = items[0]
      if (geometry.type !== 'Point') continue
      const [x,y] = geometry.coordinates
      const check = items.some(item => item.properties.needsCheck)
      const tram = items.some(item => item.properties.line === 'BT')
      const ring = items.some(({properties:q}) =>
        q.line === 'J' || (q.line === 'LT' && q.tier === 1) || q.source_type === 'existing_corridor')
      const marker = L.circleMarker([y,x],{
        ...style,weight:check || tram ? 2.5 : 2,
        color:check || tram || pale.has(p.line) ? '#302b27' : p.hex,
        dashArray:check ? '4 2' : undefined,
        fillOpacity:ring && !check && !tram ? 0.03 : 1,
        fillColor:check ? '#ffbd38' : tram ? '#FCE606' : pale.has(p.line) ? p.hex : '#fff',
        className:check ? 'jutpi-check' : ring ? 'jutpi-ring' : 'jutpi-stop',
      }).bindPopup(() => popup(items),options).addTo(group)
      onZoom.push(() => {
        const radius = map.getZoom() >= 13 ? 6 : map.getZoom() >= 11 ? 4 : 3
        marker.setRadius(check || ring || tram ? radius + 3 : radius)
      })
    }
    const update = () => onZoom.forEach(fn => fn())
    update()
    map.on('zoomend',update)
    return () => {
      map.off('zoomend',update)
      group.clearLayers()
      group.remove()
      renderer.remove()
    }
  },[map,features,filters])
  return null
}
