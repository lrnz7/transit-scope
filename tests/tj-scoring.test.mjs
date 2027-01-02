import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { indexTjStops } from '../src/tj-scoring.js'
import { validateTjData } from '../scripts/validate-tj-data.mjs'

const data = JSON.parse(readFileSync(new URL('../public/data/tj-stops.geojson', import.meta.url), 'utf8'))
const byId = new Map(data.features.map(f => [f.properties.stop_id, f]))
const network = indexTjStops(data)

// Offsets along a meridian give exact test distances without using the scorer's Haversine.
function stop(id, meters, { parent = '', corridors = [], tiers = ['brt'], verified = !!parent, boardable = true } = {}) {
  const lat = -6 + meters / 6371008.8 * 180 / Math.PI
  return {
    type: 'Feature', geometry: { type: 'Point', coordinates: [106.8, lat] },
    properties: {
      stop_id: id, stop_name: id, cluster_id: parent || id, parent_station: parent,
      is_boardable: boardable, boardable_tiers: boardable ? tiers : [],
      boardable_routes: boardable ? [...corridors, ...tiers] : [],
      facility_verified_brt: verified, facility_weight: verified ? 1 : 0.6,
      brt_main_corridors: corridors,
    },
  }
}
const non = (id, meters) => stop(id, meters, { tiers: ['non_brt'] })
const regional = (id, meters) => stop(id, meters, { tiers: ['transjabodetabek'] })
const brt = (id, meters, parent, ...corridors) => stop(id, meters, { parent, corridors })
const fixture = (...features) => indexTjStops({ type: 'FeatureCollection', features })
const score = (...features) => fixture(...features).score(-6, 106.8)
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, `${a} != ${b}`)

test('TJ memilih akses berbobot terbaik meski jarak fisiknya lebih jauh', () => {
  const result = score(non('N', 180), brt('B', 200, 'H', '1'))
  assert.equal(result.winner.stop_id, 'B')
  assert.equal(result.nearestStops[0].stop_id, 'N')
  near(result.nearestStops[0].points, 30.6)
  near(result.distanceScore, 50)
  assert.equal(result.total, 67)
  assert.equal(result.estimate_mode, 'euclidean')
})

test('TJ menghitung setiap anak pada koordinatnya dan mewarisi layanan klaster', () => {
  const result = score(
    stop('near', 790, { parent: 'H', tiers: ['transjabodetabek'] }),
    brt('far', 1010, 'H', '3'),
    stop('farther', 1050, { parent: 'H', tiers: ['non_brt'] }),
  )
  assert.equal(result.winner.stop_id, 'near')
  near(result.distanceScore, 20.5)
  assert.equal(result.transitScore, 8)
  assert.deepEqual(result.diversity, { brt: 12, non_brt: 0, transjabodetabek: 5 })
})

test('TJ hanya menghitung koridor utama unik meski kode campur angka dan string', () => {
  const result = score(brt('a', 0, 'H', 6, '6A'), brt('b', 10, 'H', '6', '6B', '15'))
  assert.deepEqual(result.brt_main_corridors, ['6'])
  assert.equal(result.diversityScore, 12)
  assert.equal(result.transitScore, 0)
  assert.equal(score(brt('a', 0, 'H', '6A', '6B')).diversityScore, 0)
})

test('TJ memakai batas inklusif 1.000 m untuk BRT dan T serta 800 m untuk N', () => {
  for (const delta of [0, 0.001]) {
    const result = score(brt('b', 1000 + delta, 'H', '1'), regional('t', 1000 + delta), non('n', 800 + delta))
    assert.equal(result.diversityScore, delta ? 0 : 22)
    assert.equal(score(brt('b', 800 + delta, 'H', '1', '2')).transitScore, delta ? 0 : 15)
  }
})

test('TJ memilih 15 untuk dua koridor satu induk dan membatasi total pada 100', () => {
  const result = score(brt('a', 0, 'H', '1'), brt('b', 12, 'H', '4'), non('n', 20), regional('t', 50))
  assert.equal(result.transitScore, 15)
  assert.deepEqual(result.transit.brt_main_corridors, ['1', '4'])
  assert.equal(result.total, 100)
})

test('TJ memilih maksimum satu koneksi 8 poin dari klaster N dan T yang berbeda', () => {
  const pair = (parent, tier, code, distance) => [
    brt(parent + 'a', distance, parent, code),
    stop(parent + 'b', distance + 1, { parent, tiers: [tier] }),
  ]
  const first = pair('H1', 'non_brt', '1', 70)
  const second = pair('H2', 'transjabodetabek', '4', 150)
  for (const features of [first, second, [...second, ...first]]) {
    assert.equal(score(...features).transitScore, 8)
  }
  assert.equal(score(...first, ...second, brt('c', 600, 'H3', '3', '5')).transitScore, 15)
})

test('TJ tidak menyatukan klaster terpisah 700 m atau memberi bonus untuk rel', () => {
  const result = score(brt('a', -350, 'H1', '1'), brt('b', 350, 'H2', '2'),
    stop('rail', 350, { parent: 'H2', tiers: ['KRL', 'MRT', 'LRT'] }))
  assert.equal(result.transitScore, 0)
  assert.equal(result.diversityScore, 15)
})

test('TJ mengabaikan titik tanpa akses naik untuk ketiga komponen', () => {
  const result = score(stop('x', 0, { parent: 'H', corridors: ['1', '2'], tiers: ['non_brt'], boardable: false }))
  assert.equal(result.total, 0)
  assert.equal(result.winner, null)
  assert.deepEqual(result.nearestStops, [])
})

test('TJ mengembalikan nol di luar jangkauan dan menerima batas tepat 1.200 m', () => {
  for (const result of [score(), score(non('N', 1200.001))]) {
    assert.equal(result.total, 0)
    assert.equal(result.winner, null)
  }
  const edge = score(non('N', 1200))
  assert.equal(edge.winner.stop_id, 'N')
  near(edge.distanceScore, 0)
})

test('TJ mendukung sensitivitas bobot dan radius tanpa mengubah indeks atau batas keragaman', () => {
  const index = fixture(non('n', 200))
  for (const nonBrtWeight of [0.5, 0.6, 0.7]) {
    near(index.score(-6, 106.8, { nonBrtWeight }).distanceScore, 50 * nonBrtWeight)
  }
  near(index.score(-6, 106.8).distanceScore, 30)
  near(index.score(-6, 106.8, { maxDistanceM: 400 }).distanceScore, 18)
  assert.equal(index.score(-6, 106.8, { maxDistanceM: 100 }).total, 5)
  assert.throws(() => index.score(-6, 106.8, { maxDistanceM: 0 }), RangeError)
  assert.throws(() => index.score(-6, 106.8, { nonBrtWeight: NaN }), RangeError)
  assert.throws(() => index.score(null, 106.8), RangeError)
})

test('TJ G00719 mewarisi fasilitas Cawang Sentral untuk B41 tanpa koridor utama di ID itu', () => {
  const { properties: p, geometry } = byId.get('G00719')
  assert.equal(p.cluster_id, 'H00030P')
  assert.deepEqual(p.boardable_routes, ['B41'])
  assert.equal(p.facility_verified_brt, true)
  assert.equal(p.facility_weight, 1)
  const [lon, lat] = geometry.coordinates
  const result = network.score(lat, lon, { nonBrtWeight: 0.5 })
  assert.equal(result.winner.stop_id, 'G00719')
  assert.equal(result.distanceScore, 60)
  assert.equal(result.transitScore, 15)
})

test('TJ empat titik utama tanpa induk tetap 0,60 tanpa bonus BRT atau transit', () => {
  const ids = ['B08047P', 'B08048P', 'B08301P', 'B08302P']
  assert.deepEqual(data.features.filter(f => f.properties.needs_review).map(f => f.properties.stop_id), ids)
  for (const id of ids) {
    const feature = byId.get(id)
    const p = feature.properties
    assert.equal(p.facility_weight, 0.6)
    assert.equal(p.facility_verified_brt, false)
    assert.ok(p.review_reason)
    assert.ok(p.brt_main_corridors.includes('4'))
    const [lon, lat] = feature.geometry.coordinates
    const result = fixture(feature).score(lat, lon)
    assert.equal(result.distanceScore, 36)
    assert.equal(result.diversity.brt, 0)
    assert.equal(result.transitScore, 0)
  }
  const unverified = stop('temp', 0, { corridors: ['1', '2'], tiers: ['brt', 'non_brt'] })
  assert.equal(score(unverified).transitScore, 0)
})

test('TJ pickup_type=1 dievaluasi per rute dan ID, bukan per kunjungan tunggal', () => {
  for (const [id, route] of [['G00282', '6K'], ['B06781P', 'D11']]) {
    const p = byId.get(id).properties
    assert.ok(p.dropoff_only_routes.includes(route))
    assert.ok(!p.boardable_routes.includes(route))
    assert.equal(p.is_boardable, true)
  }
  const p = byId.get('B06942P').properties
  assert.ok(p.boardable_routes.includes('B51'))
  assert.ok(!p.dropoff_only_routes.includes('B51'))
})

test('Rest Area TMII menampilkan P11 dan hanya menghitung P11 untuk skor', () => {
  const id = 'B03097P'
  const visual = JSON.parse(readFileSync(new URL('../public/data/bus-transjabo-stops.geojson', import.meta.url)))
  const stops = visual.features.filter(f => f.properties.route_ids.includes('P11'))
  const scored = data.features.filter(f => f.properties.boardable_routes.includes('P11'))
  assert.equal(stops.length, 20)
  assert.equal(scored.length, 20)
  const point = stops.find(f => f.properties.stop_id === id)
  const { properties, geometry } = byId.get(id)
  assert.deepEqual(point.properties.route_ids, ['P11'])
  assert.deepEqual(point.geometry, geometry)
  assert.deepEqual(geometry.coordinates, [106.8812, -6.29467])
  assert.deepEqual(properties.boardable_routes, ['P11'])
  assert.deepEqual(properties.boardable_tiers, ['transjabodetabek'])
  assert.equal(properties.cluster_id, id)
  assert.equal(properties.facility_weight, 0.6)
})

test('TJ mempertahankan tipe kosong, pola akhir pekan dan presisi koordinat Kemanggisan', () => {
  assert.equal(network.clusters.size, 2524)
  assert.equal(data.features.filter(f => f.properties.location_type === '').length, 19)
  assert.equal(data.features.filter(({properties: p}) => p.weekend_only_routes.length === p.served_routes.length).length, 9)
  assert.deepEqual(byId.get('G00434').geometry.coordinates, [106.797265, -6.189783])
  assert.deepEqual(byId.get('P00225').geometry.coordinates, [106.79726, -6.189781])
})

test('TJ validator menolak kehilangan presisi, rute terlarang, induk salah dan bobot palsu', () => {
  assert.deepEqual(validateTjData(data), { stops: 2844, routes: 105, parents: 248 })
  for (const edit of [
    f => { f.geometry.coordinates[0] = null },
    f => { f.geometry.coordinates = f.geometry.coordinates.map(x => Number(x.toFixed(5))) },
    f => { f.properties.served_routes.push('BW1') },
    f => { f.properties.served_routes.push('JAK.01') },
    f => { f.properties.cluster_id = 'other' },
    f => { f.properties.facility_weight = 0.6 },
    f => { f.properties.is_boardable = false },
  ]) {
    const changed = structuredClone(byId.get('G00434'))
    edit(changed)
    const features = data.features.map(f => f.properties.stop_id === 'G00434' ? changed : f)
    assert.throws(() => validateTjData({ type: 'FeatureCollection', features }))
  }
})

test('TJ smoke test pada pin tetap Jabodetabek', () => {
  for (const [name, lat, lon, total, id] of [
    ['Cawang Sentral', -6.250507, 106.873562, 100, 'G00719'],
    ['Dukuh Atas', -6.2056, 106.8223, 100, 'G00021'],
    ['Terminal Depok', -6.39164, 106.82466, 41, 'B05702P'],
    ['Di luar jangkauan', -6.8, 106.6, 0, null],
  ]) {
    const result = network.score(lat, lon)
    assert.equal(result.total, total, name)
    assert.equal(result.winner?.stop_id ?? null, id, name)
    console.log(name, result.total, id, result.distanceScore.toFixed(3), result.diversityScore, result.transitScore)
  }
})
