import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { arterialLines, nearestArterial } from '../src/lib/scoring.ts'
import manifest from './dataset-manifest.json' with { type: 'json' }

const entry = manifest.find(item => item.id === 'arterial-roads')
const input = readFileSync(process.argv[2])
const raw = input[0] === 31 && input[1] === 139 ? gunzipSync(input) : input
assert.equal(createHash('sha256').update(raw).digest('hex'), entry.sourceSha256)
const data = JSON.parse(raw)
assert.equal(data.osm3s.timestamp_osm_base, entry.snapshot)
assert.equal(data.elements.length, entry.sourceWays)
const original = data.elements.map(way => way.geometry.map(({ lon, lat }) => [lon, lat]))
const output = JSON.parse(readFileSync(new URL('../public/data/' + entry.file, import.meta.url)))
const lines = arterialLines(output.features)
const { pins, benchmarkChecks } = JSON.parse(readFileSync(process.argv[3]))
const samples = [...pins, ...benchmarkChecks]
assert.equal(new Set(samples.map(({ point }) => JSON.stringify(point))).size, 198)
let maximum = 0
for (const { point } of samples) {
  const before = nearestArterial(point, original)
  const after = nearestArterial(point, lines)
  assert(Number.isFinite(before) && Number.isFinite(after))
  const drift = Math.abs(before - after)
  assert(drift <= 5, point + ' drift ' + drift + ' m')
  maximum = Math.max(maximum, drift)
}
console.log(samples.length + ' titik, selisih maksimum ' + maximum.toFixed(4) + ' m')
