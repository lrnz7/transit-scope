import { useEffect, useState } from 'react'
import L from 'leaflet'
import type { Feature, LineString, MultiLineString } from 'geojson'
import type { Gate } from './lib/saw'

type Road = Feature<LineString | MultiLineString, { id: string; name?: string }>
type Files = { 'toll-gates': Gate; 'arterial-roads': Road }

export function useRoadData<K extends keyof Files>(file: K, enabled: boolean) {
  const [data, setData] = useState<Files[K][] | null>()
  const available = import.meta.env.ROAD_FILES.includes(file)
  useEffect(() => {
    if (!enabled || !available || data) return
    const controller = new AbortController()
    const { signal } = controller
    fetch('/data/' + file + '.geojson', { signal })
      .then((response) => {
        if (!response.ok) throw new Error(file)
        return response.json()
      })
      .then((collection) => {
        if (signal.aborted) return
        const features = collection.features
        setData(
          collection.type === 'FeatureCollection' && Array.isArray(features) && features.length
            ? features
            : null,
        )
      })
      .catch(() => {
        if (!signal.aborted) setData(null)
      })
    return () => controller.abort()
  }, [enabled, available, file, data])
  return available ? data : null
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
      name.textContent = gate.properties.name ?? gate.properties.id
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
