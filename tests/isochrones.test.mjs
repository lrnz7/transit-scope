import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { analyze } from '../src/lib/scoring.ts'
import { contains, indexZones, loadZones } from '../src/lib/isochrones.ts'

const square = (x, y, size) => [[x,y], [x+size,y], [x+size,y+size], [x,y+size], [x,y]]
const network = {stationById: new Map([['ui', {}]])}

test('Rel v8.4.0 mempertahankan jarak langsung dan diagnostik zona 1.200 m', () => {
  const data = name => JSON.parse(readFileSync(new URL('../public/data/' + name + '.geojson', import.meta.url)))
  const stations = data('stations').features
  const stationById = new Map(stations.map(s => [s.properties.id, s]))
  const zones = indexZones(data('walk-isochrones'), { stationById })
  const pin = [106.91347, -6.15407]
  const report = analyze(pin, stations, ['KRL', 'MRT', 'LRT Jakarta', 'LRT Jabodebek'])
  const { station, meters, minutes } = report.nearest[0]
  assert.deepEqual([station.properties.id, meters, minutes, report.score], ['pegangsaan-dua', 356, 5, 70])
  assert.equal(zones.lookup('pegangsaan-dua', pin), undefined)
  assert.equal(zones.lookup('manggarai', stationById.get('manggarai').geometry.coordinates), undefined)
  for (const [id, snap, nodes, area, fallback] of [
    ['pegangsaan-dua', 44.9, 3, 2714, false],
    ['halim', 149.22, 152, 156313, true],
    ['manggarai', 64.86, 2081, 1285184, false],
    ['lebak-bulus', 19.33, 372, 327893, true],
    ['harjamukti', 9.01, 511, 397023, false],
  ]) {
    const p = zones.rings(id).at(-1).properties
    assert.deepEqual([p.ringMeters, p.snapMeters, p.reachableNodes, p.areaM2, p.fallbackSnap],
      [1200, snap, nodes, area, fallback], id)
  }
})

function collection() {
  return { type: 'FeatureCollection', features: [1200, 400, 800].map(ringMeters => ({
    type: 'Feature', properties: { stationId: 'ui', ringMeters, snapMeters: 4, reachableNodes: 100,
      areaM2: 200000, fallbackSnap: false },
    geometry: { type: 'Polygon', coordinates: [square(106.25, -6.75, ringMeters / 2000)] },
  })) }
}

test('Walking lookup selects the smallest containing ring and includes its boundary', () => {
  const index = indexZones(collection(), network)
  assert.equal(index.lookup('ui', [106.45, -6.75]), 400)
  assert.equal(index.lookup('ui', [106.5, -6.6]), 800)
  assert.equal(index.lookup('ui', [106.8, -6.4]), 1200)
  assert.equal(index.lookup('ui', [107.4, -6]), undefined)
})

test('Walking lookup respects holes and disconnected polygons', () => {
  const zone = {geometry: {type:'MultiPolygon', coordinates: [
    [square(106,-7,1),square(106.25,-6.75,.5)], [square(107.5,-7,.25)],
  ]}}
  assert(!contains(zone, [106.5,-6.5]))
  assert(contains(zone, [107.6,-6.9]))
  assert(!contains(zone, [107.3,-6.9]))
})

test('Reject malformed, incomplete, unknown, duplicate and out-of-bounds zones', () => {
  for (const modify of [
    f => f.properties.stationId = 'x', f => f.properties.ringMeters = 800,
    f => f.properties.ringMeters = 600, f => f.geometry.type = 'Point',
    f => f.geometry.coordinates[0].pop(), f => f.geometry.coordinates[0][2] = [0, -6],
    f => f.geometry.coordinates[0][2] = [NaN, -6], f => f.geometry = null,
    f => f.properties.areaM2 = -1, f => f.properties.fallbackSnap = true,
    f => Object.assign(f.properties, {fallbackSnap:true, snapMeters:151, originalSnapMeters:4}),
  ]) {
    const data = collection()
    modify(data.features[0])
    assert.throws(() => indexZones(data, network))
  }
  assert.throws(() => indexZones({type:'FeatureCollection', features:[]}, network))
})

test('HTTP, HTML rewrite, kegagalan jaringan dan validasi menolak pemuatan zona', async t => {
  const request = t.mock.method(globalThis, 'fetch')
  for (const [response, error] of [
    [new Response('', { status: 503 }), /belum tersedia/],
    [new Response('<html>', { headers: { 'content-type': 'text/html' } }), SyntaxError],
    [Response.json({ ...collection(), features: [] }), /tidak valid/],
  ]) {
    request.mock.mockImplementation(async () => response)
    await assert.rejects(loadZones(network, new AbortController().signal), error)
  }
  request.mock.mockImplementation(async () => { throw new TypeError('Offline') })
  await assert.rejects(loadZones(network, new AbortController().signal), /Offline/)
})
