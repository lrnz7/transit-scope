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
      ...(p.source_type === 'indicative_pdf' ? ['Posisi atau trase masih indikatif.'] : []),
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
      const dashArray = p.needsCheck ? '2 4' : dash[p.line] ?? '7 5'
      L.polyline(track,{...style,interactive:false,weight:7,dashArray,
        color:pale.has(p.line) ? '#27374a' : '#fff'}).addTo(group)
      L.polyline(track,{...style,color:p.hex,weight:4,dashArray})
        .bindPopup(() => popup([item]),options).addTo(group)
    }
    for (const items of points.values()) {
      const {geometry,properties:p} = items[0]
      if (geometry.type !== 'Point') continue
      const [x,y] = geometry.coordinates
      const check = items.some(item => item.properties.needsCheck)
      L.circleMarker([y,x],{...style,radius:check ? 9 : 7,weight:check ? 3 : 2,
        color:check || pale.has(p.line) ? '#302b27' : p.hex,
        dashArray:check ? '4 2' : undefined,fillOpacity:1,fillColor:check ? '#ffbd38' : '#fff'})
        .bindPopup(() => popup(items),options).addTo(group)
    }
    return () => {
      group.clearLayers()
      group.remove()
      renderer.remove()
    }
  },[map,features,filters])
  return null
}
