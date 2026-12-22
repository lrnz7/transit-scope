import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { buildGrid, cellAt, opacity } from '../src/lib/hotspot.ts'
import { analyze } from '../src/lib/scoring.ts'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')

test('skor dan jarak hexbin sesuai analisis di pusat segienam', () => {
  const stations = JSON.parse(read('../public/data/stations.geojson')).features
  const modes = [...new Set(stations.flatMap(s => s.properties.modes))]
  const grid = buildGrid({ stations, modes }, [106.79, -6.23, 106.85, -6.18])
  assert.ok(grid.length > 1)
  for (const { geometry, bbox: [w, s, e, n], score, name, meters } of grid) {
    const ring = geometry.coordinates[0]
    assert.equal(ring.length, 7)
    assert.deepEqual(ring[0], ring[6])
    const center = [(w + e) / 2, (s + n) / 2]
    assert.equal(cellAt(grid, center).geometry, geometry)
    assert.equal(cellAt([{ geometry, bbox: [w, s, e, n] }], [w, n]), undefined)
    const report = analyze(center, stations, modes)
    assert.equal(score, report.score)
    assert.equal(meters, report.nearest[0].meters)
    assert.equal(name, report.nearest[0].station.properties.name)
  }
})

test('opasitas meningkat seiring skor', () => {
  assert.ok(opacity(0) >= 0.06 && opacity(0) <= 0.12)
  assert.ok(opacity(50) >= 0.25 && opacity(50) <= 0.35)
  assert.ok(opacity(80) >= 0.55)
  assert.ok(opacity(100) >= 0.55 && opacity(100) <= 0.65)
  for (let score = 1; score <= 100; score++) assert.ok(opacity(score) > opacity(score - 1))
})

test('tooltip bus membungkus kata secara horizontal', () => {
  const rules = read('../src/styles.css').match(/\.leaflet-tooltip\.bus-tooltip[^{]*\{([^}]+)/)[1]
  for (const rule of ['width: max-content', 'max-width: 280px', 'white-space: normal',
    'word-break: normal', 'overflow-wrap: normal']) assert.ok(rules.includes(rule), rule)
})
