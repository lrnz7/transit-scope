import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { paintStation, radiusMeters } from '../src/lib/hotspot.ts'
import { distanceScore } from '../src/lib/scoring.ts'

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8')

test('hotspot berhenti sebelum zona skor nol', () => {
  assert.ok(distanceScore(radiusMeters) > 0)
  assert.equal(distanceScore(radiusMeters + 1), 0)
  paintStation({}, 1, 1, 10, 0)
})

test('canvas memakai gradasi radial konsentris dengan tepi transparan', () => {
  const stops = []
  const ctx = {
    createRadialGradient(...args) {
      assert.deepEqual(args, [50, 60, 0, 50, 60, 20])
      return { addColorStop: (...stop) => stops.push(stop) }
    },
    fillRect(...args) { assert.deepEqual(args, [30, 40, 40, 40]) },
  }
  paintStation(ctx, 50, 60, 20, 100)
  assert.deepEqual(stops[0], [0, 'rgb(51 78 172 / 0.5)'])
  assert.deepEqual(stops.at(-1), [1, '#334EAC00'])
})

test('tooltip bus membungkus kata secara horizontal', () => {
  const rules = read('../src/styles.css').match(/\.leaflet-tooltip\.bus-tooltip[^{]*\{([^}]+)/)[1]
  for (const rule of ['width: max-content', 'max-width: 280px', 'white-space: normal',
    'word-break: normal', 'overflow-wrap: normal']) assert.ok(rules.includes(rule), rule)
})
