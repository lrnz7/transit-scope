import { useEffect, useState } from 'react'
import L from 'leaflet'
import { arterialLines, type Road } from './lib/scoring'
import { gateLabel, validGate, type Gate } from './lib/saw'

type Files = { 'toll-gates': Gate; 'arterial-roads': Road }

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

export type RoadLayers = { gates?: Gate[] | null; roads?: Road[] | null }

export function RoadLayer({ map, gates, roads }: RoadLayers & { map: L.Map }) {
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
    if (!gates) return
    const group = L.layerGroup().addTo(map)
    for (const gate of gates) {
      const name = document.createElement('span')
      name.textContent = gateLabel(gate.properties.name, gate.properties.highway_name)
      const [lon, lat] = gate.geometry.coordinates
      L.circleMarker([lat, lon], {
        radius: 6,
        color: '#fff',
        weight: 2,
        fillColor: '#334EAC',
        fillOpacity: 1,
      })
        .bindTooltip(name)
        .addTo(group)
    }
    return () => {
      group.remove()
    }
  }, [map, gates])
  return null
}
