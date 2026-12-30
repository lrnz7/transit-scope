import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { analyze, arterialLines, nearestArterial } from '../src/lib/scoring.ts'
import { nearestGate, saw } from '../src/lib/saw.ts'
import fixture from './fixtures/kosambi-sensitivity.json' with { type: 'json' }
import corridor from '../docs/audit-v8.2.0/koridor.json' with { type: 'json' }

const read = name => JSON.parse(readFileSync(new URL('../public/data/' + name + '.geojson', import.meta.url))).features
const gates = read('toll-gates')
const stations = read('stations')
const modes = [...new Set(stations.flatMap(s => s.properties.modes))]
const lines = arterialLines(read('arterial-roads'))

function measure(point, dataset, weights) {
  const nearest = nearestGate(point, dataset)
  const transit = analyze(point, stations, modes).score
  const arterial = nearestArterial(point, lines)
  return {
    meters: nearest.meters,
    toll: nearest.score,
    saw: weights.map(weight => saw(transit, nearest.score, weight, arterial).score),
  }
}

test('Kosambi 2 mempertahankan tiga entry di dua klaster', () => {
  const kosambi = gates.filter(g => g.properties.name === 'Gerbang Tol Kosambi 2')
  assert.equal(kosambi.length, 3)
  for (const { node, after } of [...fixture.gates, { node: 12254426164, after: [106.6898241, -6.0760696] }]) {
    const gate = kosambi.find(g => g.properties.osm_ref === 'node/' + node)
    assert.equal(gate.properties.id, 'toll-access-' + node)
    assert.equal(gate.properties.cluster_id, 'toll-access-' + (node === 12254426164 ? 12254426163 : 7946410271))
    assert.equal(gate.properties.access_type, 'entry')
    assert.equal(gate.properties.road_class, 'secondary')
    assert.deepEqual(gate.geometry.coordinates, after)
  }
})

test('sensitivitas Kosambi sebelum dan sesudah koreksi koordinat', () => {
  const original = structuredClone(gates)
  for (const { node, before } of fixture.gates) {
    original.find(g => g.properties.osm_ref === 'node/' + node).geometry.coordinates = before
  }
  for (const pin of fixture.pins) {
    for (const [phase, dataset] of [['before', original], ['after', gates]]) {
      const gate = dataset.find(g => g.properties.osm_ref === 'node/' + pin.node)
      assert.deepEqual(nearestGate(pin.point, dataset).coordinates, gate.geometry.coordinates)
      assert.deepEqual(measure(pin.point, dataset, fixture.weightsTransit), pin[phase])
    }
  }
})

test('33 titik koridor tetap menghasilkan 99 skor SAW acuan', () => {
  assert.equal(corridor.rows.length, 33)
  assert.deepEqual(corridor.weightsTransit, [30, 50, 70])
  for (const { point, before, name } of corridor.rows) {
    const result = measure(point, gates, corridor.weightsTransit)
    assert.equal(result.toll, before.toll, name)
    assert.deepEqual(result.saw, before.saw, name)
  }
})
