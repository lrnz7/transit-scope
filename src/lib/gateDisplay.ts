import type { Position } from 'geojson'
import { distance } from '@turf/distance'
import type { Gate, NearestGates } from './saw.ts'

const eastA = 'toll-access-7946410271'
const eastB = 'toll-access-13962275667'
const west = 'toll-access-12254426164'

export type GateGroup = {
  name: string
  road?: string
  separation?: string
  start: number
  accesses: NearestGates[number]
}

export function gateDisplay(nearest: NearestGates, gates?: Gate[] | null): GateGroup[][] {
  // nearestGates keeps each original coordinate array, even when the display name changes.
  const ids = new Map<Position, string>()
  for (const gate of gates ?? []) {
    const { id } = gate.properties
    if (id === eastA || id === eastB || id === west) ids.set(gate.geometry.coordinates, id)
  }
  return nearest.map(list => {
    const groups: GateGroup[] = []
    for (let i = 0; i < list.length; i++) {
      const gate = list[i]
      const id = ids.get(gate.coordinates)
      if (id !== eastA && id !== eastB && id !== west) {
        groups.push({ name: gate.name, start: i, accesses: [gate] })
        continue
      }
      const next = list[i + 1]
      const pair = id !== west && next && ids.get(next.coordinates) === (id === eastA ? eastB : eastA)
      groups.push({
        name: 'Gerbang Tol Kosambi 2',
        road: id === west ? 'Jl. Raya Kosambi Barat' : 'Jl. M. Husni Thamrin',
        separation: pair ? distance(gate.coordinates, next.coordinates, { units: 'meters' })
          .toLocaleString('id-ID', { maximumFractionDigits: 1 }) + ' m' : undefined,
        start: i,
        accesses: pair ? [gate, next] : [gate],
      })
      if (pair) i++
    }
    return groups
  })
}
