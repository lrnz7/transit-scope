import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { validatePlanned } from '../scripts/validate-geojson.mjs'
import { loadNetwork } from '../src/lib/network.ts'
import { loadPlanned } from '../src/lib/planned.ts'
import { analyze } from '../src/lib/scoring.ts'

const read = (path) => JSON.parse(readFileSync(new URL('../public' + path, import.meta.url)))

test('Pemuatan overlay tidak mengubah laporan di titik usulan atau pin awal', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async (url) => Response.json(read(url)))
  const network = await loadNetwork()
  assert.deepEqual(
    fetch.mock.calls.map((c) => c.arguments[0]),
    ['/data/stations.geojson', '/data/lines.geojson'],
  )
  const points = [
    [106.8187, -6.2066],
    [106.881, -6.383],
    [106.99, -6.395],
  ]
  const reports = () =>
    points.flatMap((point) =>
      [network.modes, ['KRL'], []].map((modes) => analyze(point, network.stations, modes)),
    )
  const before = reports()
  const overlay = await loadPlanned(new AbortController().signal)
  assert(overlay.some((f) => f.geometry.type === 'LineString'))
  for (const xy of points.slice(1)) {
    assert(
      overlay.some(
        (f) => f.geometry.type === 'Point' && String(f.geometry.coordinates) === String(xy),
      ),
    )
  }
  assert.deepEqual(reports(), before)
  assert.deepEqual([before[0].score, before[3].score, before[6].score], [98, 14, 0])
  assert(
    overlay.every(
      (f) => !network.stationById.has(f.properties.id) && !network.lineById.has(f.properties.id),
    ),
  )
})

test('Validator menolak status, koordinat, sumber dan referensi rencana yang salah', () => {
  const lines = read('/data/planned-lines.geojson')
  const points = read('/data/planned-stations.geojson')
  validatePlanned(points, lines)
  for (const change of [
    { status: 'active' },
    { source: '' },
    { disclaimer: '' },
    { corridors: ['unknown'] },
  ]) {
    const copy = structuredClone(points)
    Object.assign(copy.features[0].properties, change)
    assert.throws(() => validatePlanned(copy, lines))
  }
  lines.features[0].geometry.coordinates[0].reverse()
  assert.throws(() => validatePlanned(points, lines))
})
