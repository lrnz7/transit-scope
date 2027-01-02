import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { matchesGlob } from 'node:path'
import { createTjLoader } from '../src/lib/tj.ts'
import { closestPlatform } from '../src/lib/tjPlatform.ts'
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
  assert.equal(keys.size, 315)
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
  assert.equal(zones.skipped.get('gap'), 'Unsafe snap')
  assert.equal(zones.skipped.has('other'), false)
  assert.equal(zones.lookup('other', point), undefined)
  assert.equal(zones.bonusZone('test', 800, point), true)
  assert.equal(zones.bonusZone('test', 800, [106.83, -6.2]), false)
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

const data = JSON.parse(readFileSync(new URL('../public/data/tj-isochrones.geojson', import.meta.url)))
const index = indexTjStops(JSON.parse(raw))
const zones = indexTjZones(data, productionClusters(index), digest)

test('Zona lama tetap membatasi bonus setelah reklasifikasi Non-BRT', () => {
  assert.equal(data.features.length, 897)
  for (const [id, total, nonBrt, regional] of [
    ['B08052P', 36, 0, 0], ['B04671P', 47, 5, 5],
    ['B01775P', 41, 5, 0], ['B03077P', 41, 5, 0], ['B07304P', 41, 5, 0],
  ]) {
    const [{ lat, lon }] = index.clusters.get(id).stops
    const result = index.score(lat, lon, { bonusZone: zones.bonusZone })
    assert.deepEqual([result.total, result.diversity.non_brt, result.diversity.transjabodetabek],
      [total, nonBrt, regional], id)
  }
})

test('Klaster lama menolak pergeseran koordinat dan pergantian peron', () => {
  const id = 'B08052P'
  const cluster = index.clusters.get(id)
  const [stop] = cluster.stops
  for (const changed of [
    { ...stop, lat: stop.lat + 0.000001 },
    { ...stop, properties: { ...stop.properties, stop_id: 'replacement' } },
  ]) {
    const clusters = new Map(index.clusters)
    clusters.set(id, { ...cluster, stops: [changed] })
    assert.throws(() => productionClusters({ clusters }), /B08052P/)
  }
})

test('Peron terdekat mengikuti jarak minimum dan urutan awal saat seri', () => {
  const first = { lon: 106.8, lat: -6.2 }
  const second = { lon: 106.81, lat: -6.2 }
  const stops = [first, second, { ...second }]
  const platforms = { clusters: new Map([['test', { stops }]]) }
  const result = closestPlatform(platforms, 'test', [second.lon, second.lat])
  assert.equal(result.closestStop, second)
  assert.equal(result.meters, 0)
})

test('Klaster hilang atau tanpa peron tidak menghasilkan jarak atau zona terdekat', () => {
  const area = indexTjZones(fixture(), expected, digest)
  const point = [106.805, -6.195]
  for (const clusters of [new Map(), new Map([['test', { stops: [] }]])]) {
    assert.equal(closestPlatform({ clusters }, 'test', point), undefined)
    assert.deepEqual(area.nearby({ clusters }, point), [])
  }
})

function scores(lat, lon, id, direct, hybrid) {
  const base = index.score(lat, lon)
  const gated = index.score(lat, lon, { bonusZone: zones.bonusZone })
  assert.equal(base.winner.stop_id, id)
  assert.deepEqual([base.total, gated.total, gated.estimate_mode], [direct, hybrid, 'hybrid'])
  assert.deepEqual(gated.winner, base.winner)
  assert.deepEqual(gated.nearestStops, base.nearestStops)
  assert.equal(gated.distanceScore, base.distanceScore)
  return gated
}

test('Tugu Proklamasi mempertahankan tiga peron, poin jarak dan kedua skor', () => {
  const result = scores(-6.20535, 106.84773, 'B05812P', 60, 37)
  assert.deepEqual(result.nearestStops.map(s => [s.stop_id, s.stop_name, s.distanceM.toFixed(2)]), [
    ['B05812P', 'Tugu Proklamasi', '305.13'],
    ['B05813P', 'Tugu Proklamasi 2', '336.40'],
    ['B07313P', 'Jln. Sultan Agung', '422.99'],
  ])
  assert(Math.abs(result.distanceScore - 26.84620412845953) < 1e-10)
  assert.equal(result.distanceScore.toFixed(2), '26.85')
  assert.equal(zones.lookup(result.winner.cluster_id, [106.84773, -6.20535]), undefined)
  assert.equal(zones.skipped.has(result.winner.cluster_id), false)
  assert.deepEqual(zones.nearby(index, [106.84773, -6.20535]).map(h => h.zoneName),
    ['Pasar Rumput', 'Matraman', 'Paseban'])
})

test('Dua peron Mambo di luar poligon gabungan tetap mendapat skor yang sama', () => {
  const stops = index.clusters.get('H00051P').stops
  assert.deepEqual(stops.map(s => s.properties.stop_id), ['G00507', 'G00509'])
  for (const { lat, lon, properties } of stops) {
    scores(lat, lon, properties.stop_id, 90, 90)
    assert.equal(zones.lookup('H00051P', [lon, lat]), null)
  }
})

for (const [name, lat, lon, id, total, count] of [
  ['Jembatan Tiga', -6.133377, 106.792730, 'G00446', 65, 3],
  ['Sunter Kelapa Gading', -6.142928, 106.890928, 'G00494', 95, 2],
]) {
  test(name + ' memakai koordinat peron selatan', () => {
    const result = scores(lat, lon, id, 95, total)
    assert.equal(result.nearestStops[0].stop_name, name + ' Arah Selatan')
    const nearby = zones.nearby(index, [lon, lat])
    assert.equal(nearby.length, count)
    assert.equal(nearby[0].meters, 0)
    assert.equal(nearby[0].name, name + ' Arah Selatan')
    assert.equal(nearby[0].zoneName, name)
    assert.equal(nearby[0].rings.get(1200).properties.cluster_id, result.winner.cluster_id)
  })
}

test('Galunggung memakai poligon, Jatibening 2 tetap tanpa zona meski dekat halte lain', () => {
  scores(-6.2567, 106.9417, 'B01729P', 40, 40)
  assert.equal(zones.skipped.size, 16)
  assert.equal(zones.skipped.has('B01729P'), true)
  assert.deepEqual(zones.nearby(index, [106.9417, -6.2567]).map(h => h.zoneName), ['Jatibening 1'])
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
