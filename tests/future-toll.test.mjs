import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { validateRoads } from '../scripts/validate-geojson.mjs'
import { nearestGates, saw } from '../src/lib/saw.ts'
import { arterialLines, nearestArterial } from '../src/lib/scoring.ts'
import { arterialLabel } from '../src/lib/distance.ts'

const read = name => JSON.parse(readFileSync(new URL('../public/data/' + name + '.geojson', import.meta.url)))
const future = read('toll-roads-planned')
const gates = read('toll-gates').features

test('konstruksi dan rencana tidak menjadi akses, arteri atau masukan skor', t => {
  const request = t.mock.method(globalThis, 'fetch', () => assert.fail('unexpected network access'))
  const roads = arterialLines(read('arterial-roads').features)
  assert.deepEqual(arterialLines(future.features), [])
  for (const status of ['construction', 'proposed']) {
    const point = future.features.find(f => f.properties.status === status).geometry.coordinates[0]
    assert.deepEqual(nearestGates(point, future.features), [])
    const distances = nearestGates(point, gates)
    const mixed = nearestGates(point, [...future.features, ...gates])
    assert.deepEqual(mixed, distances)
    const meters = nearestArterial(point, roads)
    assert.equal(nearestArterial(point, arterialLines(future.features)), null)
    assert.match(arterialLabel(point, meters), /jalan utama/i)
    for (const weight of [30, 50, 70])
      assert.deepEqual(saw(50, mixed[0].score, weight, meters), saw(50, distances[0].score, weight, meters))
  }
  assert.equal(request.mock.callCount(), 0)
})

test('validator memisahkan koridor aktif, status OSM dan tanggal sumber', () => {
  assert.throws(() => validateRoads(future, 'toll-roads'))
  assert.throws(() => validateRoads(future, 'toll-gates'))
  for (const change of [{ status: 'aktif' }, { verification_status: 'verified' }, { osm_source_date: '2026-03-17' }]) {
    const invalid = structuredClone(future)
    Object.assign(invalid.features[0].properties, change)
    assert.throws(() => validateRoads(invalid, 'toll-roads-planned'))
  }
})
