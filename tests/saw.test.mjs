import test from 'node:test'
import assert from 'node:assert/strict'
import { arterialLines, nearestArterial } from '../src/lib/scoring.ts'
import {
  arterialFactor,
  rankAlternatives,
  sawCsv,
  classify,
  nearestGate,
  presets,
  saw,
  tollScore,
  weights,
} from '../src/lib/saw.ts'

test('preset SAW dan hasil untuk transit 80, tol 20', () => {
  assert.deepEqual(
    presets.map((p) => p.name),
    ['Fokus kereta', 'Seimbang', 'Fokus mobil'],
  )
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
  assert.equal(classify(39, 0), 'Akses terbatas')
  assert.equal(classify(40, 21), 'Akses seimbang')
  assert.equal(classify(60, 40), 'Akses kereta lebih unggul')
  assert.equal(classify(40, 60), 'Akses tol lebih unggul')
})

test('jarak Euclidean lokal dan penurunan skor tol', () => {
  const gate = (name, coordinates) => ({ type: 'Feature', properties: { name }, geometry: { type: 'Point', coordinates } })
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

test('potongan linear dengan satu pembulatan akhir', () => {
  assert.deepEqual([0, 250, 1125, 2000, 3000].map(arterialFactor), [1, 1, 0.875, 0.75, 0.75])
  assert.equal(saw(80, 81, 50, 2000).score, 60)
  assert.equal(saw(80, 81, 50, null).score, 81)
  assert.equal(saw(80, 81, 50, null).provisional, true)
  assert.equal(saw(80, 81, 50, 0).provisional, false)
  assert.equal(saw(80, 81, 50, 250).rawSawScore, 80.5)
})

test('jarak ruas arteri memakai proyeksi, ujung dan MultiLineString', () => {
  const feature = (highway, y, multi = false) => {
    const line = [
      [-1, y],
      [1, y],
    ]
    return {
      properties: { highway },
      geometry: {
        type: multi ? 'MultiLineString' : 'LineString',
        coordinates: multi ? [line] : line,
      },
    }
  }
  const motorway = feature('motorway', 0)
  const primary = feature('primary', 0.01)
  const trunk = feature('trunk', 0.005, true)
  for (const data of [null, undefined, [], [motorway, feature('secondary', 0)]]) {
    assert.equal(nearestArterial([0, 0], arterialLines(data)), null)
  }
  const lines = arterialLines([motorway, primary, trunk])
  assert.equal(Math.round(nearestArterial([0, 0], lines)), 556)
  assert.equal(Math.round(nearestArterial([1.01, 0.01], lines)), 1112)
  assert.equal(nearestArterial([0, 0.01], lines), 0)
})

test('peringkat stabil saat seri, skor nol di atas data kosong', () => {
  const rows = [0, 80, null, 92, 80].map((score, index) => ({ index, score }))
  assert.deepEqual(
    rankAlternatives(rows).map((row) => row.index),
    [3, 1, 4, 0, 2],
  )
  assert.equal(rows[0].index, 0)
})

test('CSV Excel menjaga tanda kutip dan mencegah formula dari label', () => {
  const csv = sawCsv(
    [
      {
        index: 0,
        label: ' =1;"x"',
        point: [106.8, -6],
        transit: 80,
        toll: 81,
        arterialMeters: null,
        result: saw(80, 81, 50),
      },
    ],
    50,
  )
  assert.ok(csv.startsWith('\uFEFFsep=;\r\n'))
  assert.ok(csv.includes(`"' =1;""x"""`))
  assert.ok(csv.endsWith('"80,5";"";"0";"81"'))
})

test('CSV memperlakukan awalan formula, tab dan carriage return sebagai teks', () => {
  for (const prefix of ['=', '+', '-', '@', '\t', '\r', '  +', ' \t']) {
    const label = prefix + 'Lokasi'
    const csv = sawCsv([{ index: 0, label, point: [106.78, -6.16] }], 50)
    assert.ok(csv.includes('"' + "'" + label + '"'))
  }
})
