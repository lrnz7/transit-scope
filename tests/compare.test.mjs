import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { analyze, compare } from '../src/lib/scoring.ts'

const stations = JSON.parse(
  readFileSync(new URL('../public/data/stations.geojson', import.meta.url)),
).features
const modes = ['KRL', 'MRT', 'LRT Jabodebek', 'LRT Jakarta']
const point = (id) => stations.find((s) => s.properties.id === id).geometry.coordinates

test('perbandingan mengikuti arah pemenang, termasuk setelah ditukar', () => {
  const A = analyze(point('sudirman'), stations, modes)
  const B = analyze(point('pondok-cina'), stations, modes)
  assert.equal(A.score, 100)
  assert.deepEqual(A.reachableModes.toSorted(), modes.slice(0, 3).toSorted())
  assert.equal(A.hub.properties.id, 'sudirman')
  assert.equal(B.score, 70)
  assert.deepEqual(B.reachableModes, ['KRL'])
  assert.equal(B.hub, null)
  for (const report of [A, B]) {
    assert.equal(report.buffers.length, 3)
    assert.equal(report.nearest.length, 3)
    assert.equal(report.nearest[0].minutes, 0)
  }
  assert.deepEqual(compare({ A, B }), { winner: 'A', difference: 30 })
  assert.deepEqual(compare({ A: B, B: A }), { winner: 'B', difference: 30 })
})

test('pin kosong, moda nonaktif, skor seri dan tanpa moda dalam radius', () => {
  const A = analyze(point('sudirman'), stations, ['KRL'])
  assert.deepEqual(A.reachableModes, ['KRL'])
  assert.equal(compare({ A, B: null }), null)
  assert.equal(compare({ A: null, B: A }), null)
  assert.equal(compare({ A, B: analyze(A.point, stations, []) }), null)
  assert.deepEqual(compare({ A, B: A }), { winner: null, difference: 0 })
  const outside = analyze([106.6, -6.45], stations, modes)
  assert.deepEqual(outside.reachableModes, [])
  assert.deepEqual(compare({ A: outside, B: outside }), { winner: null, difference: 0 })
})
