import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { analyze, compare } from '../src/lib/scoring.ts'
import { buildSummary } from '../src/lib/compare/buildSummary.ts'
import { indexZones } from '../src/lib/isochrones.ts'
import { reportWalking } from '../src/lib/walkingStatus.ts'

const stations = JSON.parse(
  readFileSync(new URL('../public/data/stations.geojson', import.meta.url)),
).features
const modes = ['KRL', 'MRT', 'LRT Jabodebek', 'LRT Jakarta']
const point = (id) => stations.find((s) => s.properties.id === id).geometry.coordinates

test('Panel dan ringkasan berbagi membedakan kualitas, titik akses dan jalur memutar', () => {
  const zones = indexZones(JSON.parse(readFileSync(new URL('../public/data/walk-isochrones.geojson', import.meta.url))),
    { stationById: new Map(stations.map(s => [s.properties.id, s])) })
  const pins = [[106.91347, -6.15407], point('manggarai'), [106.85750, -6.264298]]
    .map((point, index) => ({ point, index, label: '' }))
  const reports = pins.map(p => analyze(p.point, stations, modes))
  const source = { mode: 'rel', reports, zones }
  const snapshot = buildSummary(source, pins)
  const statuses = reports.map(report => reportWalking(report, zones))
  assert.deepEqual(statuses.map(s => s.kind), ['limited', 'gap', 'detour'])
  assert.deepEqual(snapshot.pins.map(p => p.walk), statuses.map(s => s.summary))
  assert.match(snapshot.pins[1].walk, /65 m dari jalan/)
  assert.match(snapshot.pins[2].walk, /1,2 km/)
  const single = buildSummary(source, [pins[0]])
  assert.equal(single.verdict, 'Pegangsaan Dua · 356 m garis lurus')
  assert.equal(single.pins[0].score, 70)
  assert.doesNotMatch(JSON.stringify(single), /di luar zona/i)
  for (const state of [undefined, null]) {
    assert.equal(buildSummary({ ...source, zones: state }, [pins[0]]).pins[0].walk,
      reportWalking(reports[0], state).summary)
  }
})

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
