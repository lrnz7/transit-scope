import test from 'node:test'
import assert from 'node:assert/strict'
import { classify, nearestGate, presets, saw, tollScore, weights } from '../src/lib/saw.ts'

test('preset SAW dan hasil untuk transit 80, tol 20', () => {
  assert.deepEqual(
    presets.map((p) => [p.transit, p.toll]),
    [
      [70, 30],
      [50, 50],
      [30, 70],
    ],
  )
  assert.deepEqual(
    presets.map((p) => saw(80, 20, p.transit).score),
    [62, 50, 38],
  )
})

test('slider membulatkan dan membatasi bobot', () => {
  for (const value of [-1, 0, 23.6, 50, 100, 101, NaN]) {
    const w = weights(value)
    assert.equal(w.transit + w.toll, 100)
    assert.ok(Math.min(w.transit, w.toll) >= 0)
  }
  assert.deepEqual(weights(23.6), { transit: 24, toll: 76 })
})

test('klasifikasi mengutamakan isolasi sebelum selisih', () => {
  assert.equal(classify(39, 0), 'Terisolasi')
  assert.equal(classify(40, 21), 'Akses Seimbang')
  assert.equal(classify(60, 40), 'Transit-Oriented')
  assert.equal(classify(40, 60), 'Bergantung Mobil')
})

test('jarak Euclidean lokal dan penurunan skor tol', () => {
  const gate = (name, coordinates) => ({ properties: { name }, geometry: { coordinates } })
  const nearest = nearestGate([0, 0], [gate('A', [0.08, 0]), gate('B', [0.003, 0.004])])
  assert.deepEqual(nearest, { name: 'B', coordinates: [0.003, 0.004], meters: 556, score: 89 })
  assert.deepEqual([0, 1000, 2500, 5000, 8000].map(tollScore), [100, 80, 50, 0, 0])
})

test('data kosong tidak menghasilkan skor atau klasifikasi', () => {
  for (const data of [null, undefined, []]) assert.equal(nearestGate([0, 0], data), null)
  assert.equal(saw(90, null, 70), null)
  assert.equal(saw(null, 90, 70), null)
  assert.equal(saw(0, 0, 50).score, 0)
})
