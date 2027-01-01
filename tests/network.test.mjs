import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { loadNetwork, stationRoutes } from '../src/lib/network.ts'
import { validate } from '../scripts/validate-geojson.mjs'
import { colorFor } from '../src/lib/railColors.ts'
import { analyze, distanceScore } from '../src/lib/scoring.ts'

const load = (name) =>
  JSON.parse(readFileSync(new URL('../public/data/' + name + '.geojson', import.meta.url)))
const points = load('stations')
const lines = load('lines')

test('Kampung Bandan menyambung dua segmen Cikarang tanpa mengubah tetangga asli', () => {
  const station = points.features.find(s => s.properties.id === 'kampung-bandan').properties
  assert.deepEqual(stationRoutes(station), [
    { id: 'cikarang', prev: 'rajawali', next: 'angke' },
    { id: 'tanjung-priok', prev: 'jakarta-kota', next: 'ancol' },
  ])
  assert.equal(station.neighbors.cikarang.prev, null)
  assert.equal(station.neighbors['cikarang-senen'].next, null)
})

test('Jatinegara tetap bercabang dan Cikarang tetap di ujung jalur', () => {
  const routes = id => stationRoutes(points.features.find(s => s.properties.id === id).properties)
  assert.deepEqual(routes('jatinegara'), [
    { id: 'cikarang', prev: 'matraman', next: 'klender' },
    { id: 'cikarang-senen', prev: null, next: 'pondok-jati' },
  ])
  assert.deepEqual(routes('cikarang'), [
    { id: 'cikarang', prev: 'metland-telagamurni', next: null },
  ])
})

test('batas skor jarak dan penurunan monoton', () => {
  for (const [m, score] of [
    [0, 60],
    [400, 60],
    [401, 59],
    [800, 45],
    [801, 44],
    [1500, 20],
    [1501, 19],
    [3000, 0],
    [85000, 0],
  ]) {
    assert.equal(distanceScore(m), score)
  }
  for (let i = 1; i <= 3100; i++) assert.ok(distanceScore(i) <= distanceScore(i - 1))
})

test('tiga moda di Dukuh Atas, bonus satu kali, filter, buffer dan menit', () => {
  const point = points.features.find((s) => s.properties.id === 'sudirman').geometry.coordinates
  const all = ['KRL', 'MRT', 'LRT Jabodebek', 'LRT Jakarta']
  for (const [count, diversity] of [0, 10, 18, 25, 25].entries()) {
    const report = analyze(point, points.features, all.slice(0, count))
    assert.equal(report.diversity, diversity)
    assert.equal(report.bonus, count ? 15 : 0)
    assert.equal(report.score, count ? 75 + diversity : 0)
    assert.equal(report.nearest.length, count ? 3 : 0)
    assert.equal(report.buffers.length, 3)
    const meters = report.nearest.map((s) => s.meters)
    assert.deepEqual(
      meters,
      meters.toSorted((a, b) => a - b),
    )
    for (const item of report.nearest) assert.equal(item.minutes, Math.ceil(item.meters / 80))
  }
  assert.equal(analyze([106.6, -6.45], points.features, all).score, 0)
})

test('moda tambahan cukup melalui data', () => {
  const s = structuredClone(points.features[0])
  s.properties.modes = ['Bus']
  s.properties.is_hub = false
  assert.equal(analyze(s.geometry.coordinates, [s], ['Bus']).score, 70)
})

test('tolak data duplikat, properti kosong, koordinat rusak, dan tetangga tidak konsisten', () => {
  validate(points, lines)
  for (const corrupt of [
    (s) => s.push(s[0]),
    (s) => (s[0].properties.city = ' '),
    (s) => delete s[0].properties.is_hub,
    (s) => s[0].geometry.coordinates.reverse(),
    (s) => (s[0].geometry.coordinates[0] = 108),
    (s) => (s[0].properties.neighbors.bogor.next = null),
    (_, l) => l[0].geometry.coordinates[1].reverse(),
    (_, l) => l[0].geometry.coordinates.reverse(),
  ]) {
    const p = structuredClone(points),
      l = structuredClone(lines)
    corrupt(p.features, l.features)
    assert.throws(() => validate(p, l))
  }
})

test('cakupan lima lin KRL, cabang dan urutan stasiun perpanjangan', () => {
  const corridor = (id) =>
    lines.features.find((line) => line.properties.id === id).properties.stations
  assert.deepEqual(corridor('bogor').slice(-5), [
    'depok',
    'citayam',
    'bojong-gede',
    'cilebut',
    'bogor',
  ])
  assert.deepEqual(corridor('nambo'), ['citayam', 'pondok-rajeg', 'cibinong', 'nambo'])
  assert.deepEqual(corridor('cikarang').slice(-5), [
    'bekasi-timur',
    'tambun',
    'cibitung',
    'metland-telagamurni',
    'cikarang',
  ])
  assert.deepEqual(corridor('cikarang').slice(3, 6), ['tanah-abang', 'bni-city', 'sudirman'])
  assert.ok(!points.features.some((s) => s.properties.id === 'karet'))
  const bni = points.features.find((s) => s.properties.id === 'bni-city')
  assert.deepEqual(bni.properties.corridors, ['cikarang', 'basoetta'])
  assert.deepEqual(corridor('rangkasbitung').slice(-13), [
    'serpong',
    'cisauk',
    'cicayur',
    'jatake',
    'parung-panjang',
    'cilejit',
    'daru',
    'tenjo',
    'tigaraksa',
    'cikoya',
    'maja',
    'citeras',
    'rangkasbitung',
  ])
  assert.deepEqual(corridor('tangerang'), [
    'duri',
    'grogol',
    'pesing',
    'taman-kota',
    'bojong-indah',
    'rawa-buaya',
    'kalideres',
    'poris',
    'batuceper',
    'tanah-tinggi',
    'tangerang',
  ])
  assert.deepEqual(corridor('tanjung-priok'), [
    'jakarta-kota',
    'kampung-bandan',
    'ancol',
    'jakarta-international-stadium',
    'tanjung-priok',
  ])
  for (const id of ['citayam', 'bogor', 'nambo', 'cikarang', 'rangkasbitung']) {
    const station = points.features.find((s) => s.properties.id === id)
    const report = analyze(station.geometry.coordinates, points.features, ['KRL'])
    assert.equal(report.nearest[0].station.properties.id, id)
    assert.equal(report.nearest[0].meters, 0)
  }
})

test('LRT Jakarta 1B memiliki stasiun terpisah dari KRL di Manggarai dan Matraman', () => {
  const line = lines.features.find((l) => l.properties.id === 'lrt-jakarta')
  assert.deepEqual(line.properties.stations, [
    'manggarai-lrt',
    'proklamasi',
    'matraman-lrt',
    'pramuka-bpkp',
    'rawamangun',
    'velodrome',
    'equestrian',
    'pulomas',
    'boulevard-selatan',
    'boulevard-utara',
    'pegangsaan-dua',
  ])
  const station = (id) => points.features.find((s) => s.properties.id === id)
  assert.deepEqual(station('matraman').properties.modes, ['KRL'])
  const hub = station('manggarai')
  assert.equal(hub.properties.is_hub, true)
  assert.deepEqual(hub.properties.modes, ['KRL'])
  assert.equal(analyze(hub.geometry.coordinates, points.features, ['KRL']).bonus, 15)
  const lrt = station('manggarai-lrt')
  assert.equal(lrt.properties.is_hub, false)
  assert.deepEqual(lrt.properties.modes, ['LRT Jakarta'])
  const report = analyze(hub.geometry.coordinates, points.features, ['LRT Jakarta'])
  assert.equal(report.nearest[0].station, lrt)
  assert.ok(report.nearest[0].meters > 0)
  assert.equal(report.bonus, 0)
  assert.equal(station('pasar-pramuka'), undefined)
  let index = -1
  for (const id of line.properties.stations) {
    const [lon, lat] = station(id).geometry.coordinates
    index = line.geometry.coordinates.findIndex(([x, y], i) => i > index && x === lon && y === lat)
    assert.ok(index >= 0, id)
  }
})

test('Basoetta tersambung dari Bogor melalui Manggarai sampai titik berhenti bandara', () => {
  const line = lines.features.find((l) => l.properties.id === 'basoetta')
  assert.deepEqual(line.properties.osm_relations, [17675694, 17675695])
  assert.equal(line.properties.mode, 'KRL')
  assert.equal(colorFor(line.properties), '#1E3A8A')
  assert.equal(colorFor({ id: 'tangerang' }), '#C25F28')
  assert.equal(colorFor({ id: 'bogor' }), '#EC2329')
  const ids = [
    'bogor',
    'depok-baru',
    'manggarai',
    'bni-city',
    'duri',
    'rawa-buaya',
    'batuceper',
    'bandara-soekarno-hatta',
  ]
  assert.deepEqual(line.properties.stations, ids)
  const stops = points.features.filter((s) => s.properties.corridors.includes('basoetta'))
  assert.equal(stops.length, ids.length)
  for (const id of ids.slice(0, -1)) {
    const station = stops.find((s) => s.properties.id === id)
    assert.equal(station.properties.is_hub, true)
    assert.ok(station.properties.corridors.length > 1)
    assert.equal(
      points.features.filter((s) => s.properties.name === station.properties.name).length,
      1,
    )
  }
  const airport = stops.find((s) => s.properties.id === ids.at(-1))
  const xy = airport.geometry.coordinates
  assert.deepEqual(xy, [106.6510538, -6.1278915])
  const coords = line.geometry.coordinates
  assert.deepEqual(coords.at(-1), xy)
  const batuceper = stops.find((s) => s.properties.id === 'batuceper')
  const index = coords.findIndex((c) => c.join() === batuceper.geometry.coordinates.join())
  assert.ok(index > 0 && coords.length - index > 10)
  const report = analyze(xy, points.features, ['KRL'])
  assert.equal(report.nearest[0].station, airport)
  assert.equal(report.nearest[0].meters, 0)
  assert.equal(report.score, 70)
  assert.equal(analyze(xy, points.features, ['MRT']).score, 0)
})

test('data rel tidak konsisten ditolak dan cache stasiun pulih saat dicoba lagi', async t => {
  let corrupt
  t.mock.method(globalThis, 'fetch', async url => {
    const stations = load('stations')
    const lines = load('lines')
    corrupt?.(stations.features[0].properties, lines.features[0].properties)
    return Response.json(url.includes('stations') ? stations : lines)
  })
  for (corrupt of [
    s => s.corridors.push('missing'),
    s => s.modes.push('unknown'),
    s => delete s.neighbors,
    s => { s.neighbors[s.corridors[0]].prev = 'missing' },
    (_, l) => l.stations.push('missing'),
    (_, l) => { l.mode = '' },
  ]) await assert.rejects(loadNetwork())
  corrupt = undefined
  const network = await loadNetwork()
  assert.ok(network.stationById.has('rangkasbitung'))
})
