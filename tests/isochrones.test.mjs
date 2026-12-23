import { test } from 'node:test'
import assert from 'node:assert/strict'
import { contains, indexZones, loadZones } from '../src/lib/isochrones.ts'

const square = (x, y, size) => [[x,y], [x+size,y], [x+size,y+size], [x,y+size], [x,y]]
const network = {stationById: new Map([['ui', {}]])}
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

test('Missing data and an HTML rewrite reject the optional request', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response('', {status:404}))
  await assert.rejects(loadZones(network, new AbortController().signal))
  fetch.mock.mockImplementation(async () => new Response('<html>'))
  await assert.rejects(loadZones(network, new AbortController().signal))
})
