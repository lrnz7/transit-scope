import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { validatePlanned } from '../scripts/validate-geojson.mjs'
import { loadNetwork } from '../src/lib/network.ts'
import { loadPlanned, visibleProposal } from '../src/lib/planned.ts'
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
    [106.823, -6.183],
    [107.174, -6.319],
  ]
  const reports = () =>
    points.flatMap((point) =>
      [network.modes, ['KRL'], []].map((modes) => analyze(point, network.stations, modes)),
    )
  const before = reports()
  const overlay = await loadPlanned(new AbortController().signal)
  assert(overlay.some((f) => f.geometry.type === 'LineString'))
  for (const xy of points.slice(3)) {
    assert(
      overlay.some(
        (f) => f.geometry.type === 'Point' && String(f.geometry.coordinates) === String(xy),
      ),
    )
  }
  assert.deepEqual(reports(), before)
  assert.deepEqual([before[0].score, before[3].score, before[6].score], [98, 14, 0])
  assert.equal(fetch.mock.calls.at(-1).arguments[0], '/data/jutpi3-tier1.geojson')
  assert(
    overlay.every(
      (f) => !network.stationById.has(f.properties.key) && !network.lineById.has(f.properties.key),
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

test('Filter visual hanya menyembunyikan data parsial dan menolak garis BT', () => {
  const features = read('/data/jutpi3-tier1.geojson').features
  const warning = features.find(f => f.properties.needsCheck)
  const partial = structuredClone(warning)
  Object.assign(partial.properties, {tier:null,defaultOff:true,needsCheck:false})
  const bt = structuredClone(features.find(f => f.geometry.type === 'LineString'))
  bt.properties.line = 'BT'
  for (const tier1 of [true,false]) for (const show of [true,false]) {
    const filters = {tier1,partial:show}
    assert.equal(visibleProposal(warning,filters),tier1)
    assert.equal(visibleProposal(partial,filters),show)
    assert.equal(visibleProposal(bt,filters),false)
  }
})
