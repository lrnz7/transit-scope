import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { matchesGlob } from 'node:path'
import { createTjLoader } from '../src/lib/tj.ts'
import { indexTjZones, loadTjZones, productionClusters } from '../src/lib/tjIsochrones.ts'
import { indexTjStops } from '../src/tj-scoring.js'
import { precacheExclusions, tjZoneRule } from '../vite.config.ts'

const raw = readFileSync(new URL('../public/data/tj-stops.geojson', import.meta.url))
const digest = createHash('sha256').update(raw).digest('hex')
const expected = new Map([['test', ['a']]])

function fixture() {
  return {
    type: 'FeatureCollection', snapshot: 'test', attribution: 'OpenStreetMap test', stops_sha256: digest,
    features: [800, 1000, 1200].map(ringMeters => ({
      type: 'Feature',
      properties: { cluster_id: 'test', stop_ids: ['a'], estimate_mode: 'network', ringMeters },
      geometry: { type: 'Polygon', coordinates: [[[106.8, -6.2], [106.81, -6.2],
        [106.81, -6.19], [106.8, -6.19], [106.8, -6.2]]] },
    })),
  }
}

test('Hanya permintaan zona eksplisit yang mengunduh berkas, kegagalan tidak mengubah skor', async t => {
  const request = t.mock.method(globalThis, 'fetch', async () => new Response(raw))
  const index = await createTjLoader()()
  assert.equal(await index.stopsSha256, digest)
  assert.equal(request.mock.callCount(), 1)
  const keys = productionClusters(index)
  assert.equal(keys.size, 316)
  assert(keys.has('B06942P') && !keys.has('B06781P'))
  const before = index.score(-6.250507, 106.873562)
  for (const bad of [new Response('', { status: 404 }), new Response('<html>'),
    new Response('{}', { headers: { 'content-type': 'text/html' } }), Response.json(fixture())]) {
    request.mock.mockImplementation(async () => bad)
    await assert.rejects(loadTjZones(index, new AbortController().signal, ''))
    assert.equal(request.mock.calls.at(-1).arguments[0], '/data/tj-isochrones.geojson')
    assert.deepEqual(index.score(-6.250507, 106.873562), before)
  }
  await assert.rejects(loadTjZones(index, AbortSignal.abort(), ''))
  assert.equal(request.mock.callCount(), 5)
})

test('Tolak SHA kedaluwarsa, anggota salah, duplikat dan poligon rusak', () => {
  assert.throws(() => indexTjZones(fixture(), expected, '0'.repeat(64)))
  for (const mutate of [
    f => f.properties.stop_ids = ['z'], f => f.properties.ringMeters = 1000,
    f => f.geometry.coordinates[0].pop(), f => f.geometry.type = 'Point',
    f => f.geometry.coordinates[0][1] = [-6, 106],
    f => f.geometry.coordinates = [[[106.8, -6], [106.81, -6], [106.82, -6], [106.8, -6]]],
  ]) {
    const data = fixture()
    mutate(data.features[0])
    assert.throws(() => indexTjZones(data, expected, digest))
  }
})

test('Zona membatasi bonus, jarak dan pemenang tetap Euclidean', () => {
  const { bonusZone } = indexTjZones(fixture(), expected, digest)
  assert.equal(bonusZone('test', 800, [106.8, -6.2]), true)
  assert.equal(bonusZone('other', 800, [106.799, -6.2]), undefined)
  const index = indexTjStops({ type: 'FeatureCollection', features: [{
    geometry: { type: 'Point', coordinates: [106.8, -6.2] },
    properties: { stop_id: 'a', parent_station: 'test', cluster_id: 'test', is_boardable: true,
      facility_verified_brt: true, facility_weight: 1, brt_main_corridors: ['1', '2'],
      boardable_routes: ['1', '2', 'B11', '7W'], boardable_tiers: ['brt', 'transjabodetabek', 'non_brt'] },
  }] })
  const base = index.score(-6.2, 106.799)
  const gated = index.score(-6.2, 106.799, { bonusZone })
  assert.equal(base.transitScore + base.diversityScore, 40)
  assert.equal(gated.transitScore + gated.diversityScore, 0)
  assert.equal(gated.distanceScore, base.distanceScore)
  assert.deepEqual(gated.winner, base.winner)
  assert.deepEqual(gated.nearestStops, base.nearestStops)
  assert.deepEqual(index.score(-6.2, 106.799, { bonusZone: () => undefined }), base)
  const mixed = index.score(-6.2, 106.799, { bonusZone: (_, radius) => radius === 1000 })
  assert.equal(mixed.diversityScore, 20)
  assert.equal(mixed.transitScore, 0)
})

test('Workbox memisahkan zona TJ dari precache dan cache halte', () => {
  const path = 'data/tj-isochrones.geojson'
  assert(precacheExclusions.some(glob => matchesGlob(path, glob)))
  assert(tjZoneRule.urlPattern.test('/' + path))
  assert(!tjZoneRule.urlPattern.test('/data/tj-stops.geojson'))
  assert.equal(tjZoneRule.handler, 'NetworkFirst')
  assert.equal(tjZoneRule.options.cacheName, 'transitscope-tj-isochrones-v1')
  assert.deepEqual(tjZoneRule.options.cacheableResponse.statuses, [200])
})

test('skipped_euclidean menerima alasan hanya untuk klaster tanpa poligon', () => {
  const keys = new Map([...expected, ['gap', ['b']]])
  const data = { ...fixture(), skipped_euclidean: { gap: 'Unsafe snap' } }
  const zones = indexTjZones(data, keys, digest)
  const point = [106.805, -6.195]
  assert.equal(zones.bonusZone('gap', 800, point), undefined)
  assert.equal(zones.lookup('gap', point), undefined)
  assert.equal(zones.lookup('test', point).properties.ringMeters, 800)
  assert.equal(zones.lookup('test', [106.83, -6.2]), null)
  for (const skipped_euclidean of [{ foreign: 'x' }, { test: 'x' }, { gap: '' },
    { gap: '   ' }, { gap: 1 }, { gap: null }, { gap: {} }, []]) {
    assert.throws(() => indexTjZones({ ...data, skipped_euclidean }, keys, digest))
  }
  for (const features of [data.features.slice(1), [...data.features, data.features[0]]]) {
    assert.throws(() => indexTjZones({ ...data, features }, keys, digest))
  }
})

test('Zona terkecil yang mencakup pin mengikuti urutan radius, bukan urutan fitur', () => {
  const data = fixture()
  data.features[0].geometry.coordinates[0][1][0] = 106.802
  data.features[0].geometry.coordinates[0][2][0] = 106.802
  data.features.reverse()
  assert.equal(indexTjZones(data, expected, digest).lookup('test', [106.805, -6.195]).properties.ringMeters, 1000)
})

test('Galunggung memakai poligon, Jatibening 2 tetap tanpa zona meski dekat halte lain', () => {
  const data = JSON.parse(readFileSync(new URL('../public/data/tj-isochrones.geojson', import.meta.url)))
  const index = indexTjStops(JSON.parse(raw))
  const zones = indexTjZones(data, productionClusters(index), digest)
  for (const [lon, lat, id, radius] of [
    [106.8225, -6.2035, 'H00283P', 800],
    [106.8235, -6.2035, 'H00283P', 1000],
    [106.82365, -6.20485, 'H00283P', null],
    [106.9417, -6.2567, 'B01729P', undefined],
  ]) {
    assert.equal(index.score(lat, lon).nearestStops[0].cluster_id, id)
    const zone = zones.lookup(id, [lon, lat])
    assert.equal(zone && zone.properties.ringMeters, radius)
  }
})
