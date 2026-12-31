import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { gateDisplay } from '../src/lib/gateDisplay.ts'
import { nearestGates } from '../src/lib/saw.ts'

const gates = JSON.parse(readFileSync('public/data/toll-gates.geojson')).features
const east = 'Jl. M. Husni Thamrin'
const west = 'Jl. Raya Kosambi Barat'
const point = id => gates.find(g => g.properties.id === 'toll-access-' + id).geometry.coordinates

test('Kosambi 2 mempertahankan pemenang, urutan, jarak dan ketiga tujuan rute', () => {
  for (const id of [7946410271, 13962275667, 12254426164]) {
    const nearest = nearestGates(point(id), gates)
    const original = structuredClone(nearest)
    const [groups] = gateDisplay([nearest], gates)
    const roads = id === 12254426164 ? [west, east] : [east, west]
    assert.deepEqual(groups.map(g => g.road), roads)
    assert.equal(groups.find(g => g.road === east).accesses.length, 2)
    assert.equal(groups.find(g => g.road === east).separation, '34,7 m')
    assert.equal(groups.find(g => g.road === west).separation, undefined)
    assert.equal(groups[0].accesses[0].coordinates, point(id))
    assert.deepEqual(groups.flatMap(g => g.accesses), original)
    assert.deepEqual(nearest, original)
  }
})

test('satu akses timur, ID lain, nama dan koordinat yang sama tidak memicu penggabungan', () => {
  const nearest = nearestGates(point(7946410271), gates)
  const [single, empty] = gateDisplay([nearest.slice(0, 1), []], gates)
  assert.equal(single[0].road, east)
  assert.equal(single[0].accesses.length, 1)
  assert.deepEqual(empty, [])
  const other = gates.map(g => ({ ...g, properties: { ...g.properties, id: 'other-' + g.properties.id } }))
  for (const [list, data] of [[nearest, other], [nearestGates(point(3262788250), gates), gates],
    [nearestGates([106.7960184, -6.1802147], gates), gates]]) {
    const [groups] = gateDisplay([list], data)
    assert.deepEqual(groups.map(g => g.name), list.map(g => g.name))
    assert(groups.every(g => !g.road && g.accesses.length === 1))
  }
})
