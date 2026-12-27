import test from 'node:test'
import assert from 'node:assert/strict'
import { memoPoints, spatialGrid } from '../src/lib/spatial.ts'
import { nearestArterial } from '../src/lib/scoring.ts'
import { pinLayout } from '../src/lib/pinLayout.ts'
import { indexTjStops } from '../src/tj-scoring.js'
import { productionClusters } from '../src/lib/tjIsochrones.ts'

test('Segmen panjang dan dataset pengganti', () => {
  const p = [106.8, -6.2]
  assert.equal(nearestArterial(p, [[[106.3, -6.2], [107.3, -6.2]]]), 0)
  assert.ok(nearestArterial(p, [[[106.3, -6.3], [107.3, -6.3]]]) > 11000)
  const grid = spatialGrid(128)
  grid.add('line', 600, 160, 20, 160)
  grid.add('far', 900, 1000)
  assert.deepEqual([...grid.near(300, 160, 23)], ['line'])
})

test('Cache mempertahankan titik aktif saat satu dari 1, 3 dan 5 pin bergerak', () => {
  for (const n of [1, 3, 5]) {
    let calls = 0
    const at = memoPoints(() => ++calls)
    for (let frame = 0; frame < 80; frame++) {
      at([106.8 + frame * 1e-10, -6.2])
      for (let i = 1; i < n; i++) assert.equal(at([106.8, -6.2 + i / 100]), i + 1)
    }
    assert.equal(calls, 80 + n - 1)
  }
})

test('Pemisahan 2–5 pin menjaga titik asli dan posisi pin yang jauh', () => {
  for (let n = 2; n <= 5; n++) {
    for (const delta of [0, 3, 21, -12]) {
      const points = Array.from({ length: n }, (_, i) => ({ x: 120 + i * delta, y: 120 }))
      const original = points.map(p => ({ ...p }))
      const result = pinLayout(points)
      assert.deepEqual(points, original)
      for (const [i, { center }] of result.entries())
        for (const { center: p } of result.slice(i + 1))
          assert.ok(Math.hypot(p.x - center.x, p.y - center.y) >= 41)
    }
  }
  assert.equal(pinLayout([{ x: 0, y: 0 }, { x: 200, y: 0 }])[1].tilt, '0deg')
})

test('Cakupan TJ mengikuti klaster dan rute baru, cache mengikuti parameter dan indeks', () => {
  function stop(id, verified, routes) {
    return { geometry: { type: 'Point', coordinates: [106.8, -6.2] }, properties: {
      cluster_id: id, stop_id: id, is_boardable: true, boardable_routes: routes,
      boardable_tiers: [verified ? 'brt' : 'transjabodetabek'], brt_main_corridors: [],
      facility_verified_brt: verified, facility_weight: verified ? 1 : 0.6,
    } }
  }
  const data = { type: 'FeatureCollection', features: [
    stop('hub', false, ['X1', 'X2']), stop('local', false, ['X1']), stop('new', true, ['1']),
  ] }
  const index = indexTjStops(data)
  assert.deepEqual([...productionClusters(index).keys()], ['hub', 'new'])
  const result = index.score(-6.2, 106.8)
  assert.equal(index.score(-6.2, 106.8), result)
  assert.equal(result.winner.stop_id, 'new')
  assert.equal(index.score(-6.2, 106.8, { nonBrtWeight: 1 }).winner.stop_id, 'hub')
  data.features.pop()
  assert.equal(indexTjStops(data).score(-6.2, 106.8).winner.stop_id, 'hub')
})
