import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { validatePlanned } from '../scripts/validate-geojson.mjs'
import { loadNetwork } from '../src/lib/network.ts'
import { lineStyle, lineTitle, loadPlanned, planModes, visibleProposal } from '../src/lib/planned.ts'
import { analyze } from '../src/lib/scoring.ts'

const modes = { krl: true, mrt: true, lrt: true, local: true }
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
    [107.16908651762935, -6.325167215701708],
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
  assert.equal(fetch.mock.calls.at(-1).arguments[0], '/data/jutpi3.geojson')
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
  const features = read('/data/jutpi3.geojson').features
  const warning = features.find(f => f.properties.needsCheck)
  const partial = structuredClone(warning)
  Object.assign(partial.properties, {tier:null,defaultOff:true,needsCheck:false})
  const bt = structuredClone(features.find(f => f.geometry.type === 'LineString'))
  bt.properties.line = 'BT'
  for (const tier1 of [true,false]) for (const show of [true,false]) {
    const filters = {modes,tier1,tier2:false,tier3:false,partial:show}
    assert.equal(visibleProposal(warning,filters),tier1)
    assert.equal(visibleProposal(partial,filters),show)
    assert.equal(visibleProposal(bt,filters),false)
  }
})

test('Filter tiap tier menjaga peringatan, ring rel aktif dan sambungan BK', () => {
  const features = read('/data/jutpi3.geojson').features
  const select = (tier1,tier2,tier3,partial) =>
    features.filter(f => visibleProposal(f,{modes,tier1,tier2,tier3,partial}))
  const first = select(true,false,false,false)
  assert.equal(first.filter(f => f.properties.line === 'BK' && f.geometry.type === 'LineString').length,7)
  assert(first.every(f => f.geometry.type === 'Point' || !['J','LT'].includes(f.properties.line)))
  const all = select(true,true,true,false)
  assert.equal(all.filter(f => f.geometry.type === 'Point' && f.properties.needsCheck).length,19)
  assert(all.every(f => !f.properties.defaultOff))
  assert.equal(select(true,true,true,true).filter(f => f.geometry.type === 'Point' && f.properties.defaultOff).length,7)
  assert.deepEqual(select(false,true,false,false).every(f => f.properties.tier === 2),true)
  assert.equal(select(false,false,true,false).filter(f => f.geometry.type === 'Point').length,182)
})

test('Legenda moda 2045 mencakup setiap kode tepat sekali dengan pola berbeda', () => {
  const codes = planModes.flatMap(mode => mode.lines)
  assert.equal(codes.length,27)
  assert.equal(new Set(codes).size,27)
  assert.equal(new Set(planModes.map(mode => mode.dash)).size,4)
  assert.notEqual(lineStyle('LT').dashArray,lineStyle('LB').dashArray)
  assert.notEqual(lineStyle('M').dashArray,lineStyle('DT').dashArray)
  assert.equal(lineTitle('DC'),'LRT · DC · Depok–Cileungsi')
  assert.equal(lineTitle('BT'),'Trem · BT · Bogor')
  for (const code of codes) assert(lineTitle(code).split(' · ')[2].length > 0)
})

test('Filter moda hanya menyaring titik dan segmen JUTPI dari moda yang dimatikan', () => {
  const features = read('/data/jutpi3.geojson').features
  const all = { modes, tier1:true, tier2:true, tier3:true, partial:true }
  const visible = features.filter(f => visibleProposal(f,all))
  for (const {id,lines} of planModes) {
    const filters = { ...all, modes:{...modes,[id]:false} }
    const codes = new Set(lines)
    const removed = visible.filter(f => codes.has(f.properties.line))
    assert(removed.some(f => f.geometry.type === 'LineString'))
    assert(removed.some(f => f.geometry.type === 'Point'))
    assert.deepEqual(features.filter(f => visibleProposal(f,filters)),
      visible.filter(f => !codes.has(f.properties.line)))
  }
  const kota = visible.filter(f => f.geometry.type === 'Point' && f.properties.stops[0].simpul === 'B-01')
  const onlyLrt = {...all, modes:{krl:false,mrt:false,lrt:true,local:false}}
  assert.deepEqual(kota.filter(f => visibleProposal(f,onlyLrt)).map(f => f.properties.key),['S-30'])
})
