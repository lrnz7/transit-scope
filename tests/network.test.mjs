import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { validate } from '../scripts/validate-geojson.mjs'
import { analyze, distanceScore } from '../src/lib/scoring.ts'

const load = (name) =>
  JSON.parse(readFileSync(new URL('../public/data/' + name + '.geojson', import.meta.url)))
const points = load('stations')
const lines = load('lines')

test('batas skor jarak dan penurunan monoton', () => {
  for (const [m, score] of [
    [0, 60],
    [400, 60],
    [401, 59],
    [800, 45],
    [801, 44],
    [1500, 20],
    [1501, 19],
    [3000, 0],
    [85000, 0],
  ]) {
    assert.equal(distanceScore(m), score)
  }
  for (let i = 1; i <= 3100; i++) assert.ok(distanceScore(i) <= distanceScore(i - 1))
})

test('tiga moda di Dukuh Atas, bonus satu kali, filter, buffer dan menit', () => {
  const point = points.features.find((s) => s.properties.id === 'sudirman').geometry.coordinates
  const all = ['KRL', 'MRT', 'LRT Jabodebek', 'LRT Jakarta']
  for (const [count, diversity] of [0, 10, 18, 25, 25].entries()) {
    const report = analyze(point, points.features, all.slice(0, count))
    assert.equal(report.diversity, diversity)
    assert.equal(report.bonus, count ? 15 : 0)
    assert.equal(report.score, count ? 75 + diversity : 0)
    assert.equal(report.nearest.length, count ? 3 : 0)
    assert.equal(report.buffers.length, 3)
    const meters = report.nearest.map((s) => s.meters)
    assert.deepEqual(
      meters,
      meters.toSorted((a, b) => a - b),
    )
    for (const item of report.nearest) assert.equal(item.minutes, Math.ceil(item.meters / 80))
  }
  assert.equal(analyze([106.6, -6.45], points.features, all).score, 0)
})

test('moda tambahan cukup melalui data', () => {
  const s = structuredClone(points.features[0])
  s.properties.modes = ['Bus']
  s.properties.is_hub = false
  assert.equal(analyze(s.geometry.coordinates, [s], ['Bus']).score, 70)
})

test('tolak data duplikat, properti kosong, koordinat rusak, dan tetangga tidak konsisten', () => {
  validate(points, lines)
  for (const corrupt of [
    (s) => s.push(s[0]),
    (s) => (s[0].properties.city = ' '),
    (s) => delete s[0].properties.is_hub,
    (s) => s[0].geometry.coordinates.reverse(),
    (s) => (s[0].geometry.coordinates[0] = 108),
    (s) => (s[0].properties.neighbors.bogor.next = null),
    (_, l) => l[0].geometry.coordinates[1].reverse(),
    (_, l) => l[0].geometry.coordinates.reverse(),
  ]) {
    const p = structuredClone(points),
      l = structuredClone(lines)
    corrupt(p.features, l.features)
    assert.throws(() => validate(p, l))
  }
})
