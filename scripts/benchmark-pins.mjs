// Run with Node 24 from the repo root. The reference is the stacked release parent.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { arterialLines, nearestArterial } from '../src/lib/scoring.ts'
import { indexTjStops } from '../src/tj-scoring.js'

const temp = mkdtempSync('./.bench-')
async function reference(path) {
  const file = temp + '/' + path.split('/').at(-1)
  writeFileSync(file, execFileSync('git', ['show', '90deedf:' + path]))
  return import(new URL('../' + file, import.meta.url))
}
const read = name => JSON.parse(readFileSync('public/data/' + name + '.geojson'))
const roads = read('arterial-roads').features
const stops = read('tj-stops')
const pins = [[106.8272,-6.1754], [106.8,-6.23], [106.87,-6.25], [106.79,-6.18], [106.74,-6.29]]
function prepare(arterial, tj) {
  const lines = arterialLines(roads)
  const index = tj(stops)
  return point => [arterial(point, lines), index.score(point[1], point[0])]
}
try {
  const before = prepare((await reference('src/lib/scoring.ts')).nearestArterial,
    (await reference('src/tj-scoring.js')).indexTjStops)
  const after = prepare(nearestArterial, indexTjStops)
  for (const point of [...pins, [106.2,-6.95], [107.35,-5.85], [0,0],
    ...Array.from({length: 80}, (_, i) => [106.55 + (i*17%80)/130, -6.05 - (i*23%80)/200])])
    assert.deepEqual(after(point), before(point))
  for (const count of [1, 3, 5]) {
    const frames = Array.from({length: 101}, (_, i) =>
      [[106.8272+i*0.00003,-6.1754], ...pins.slice(1,count)])
    const times = [[], []]
    for (const frame of frames) {
      const outputs = [before, after].map((query, j) => {
        const start = performance.now()
        const results = frame.map(query)
        times[j].push(performance.now()-start)
        return results
      })
      assert.deepEqual(outputs[0], outputs[1])
    }
    const [a,b] = times.map(samples => samples.sort((x,y) => x-y)[50])
    console.log(count, 'pin, median ms/frame', a.toFixed(4), b.toFixed(4), (a/b).toFixed(1)+'x')
  }
} finally {
  rmSync(temp, { recursive: true })
}
