import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

// Keep validation independent of the builder and the locally ignored GTFS archive.
const main = new Set(Array.from({ length: 14 }, (_, i) => String(i + 1)))
const approved = new Map()
for (const [tier, codes] of [
  ['brt', [...main, ...'2A 3F 3H 4D 5C 6A 6B 6V 7F 9A 9C 9ST 10H 13B L13E'.split(' ')]],
  ['non_brt', `1A 1B 1C 1E 1F 1H 1M 1P 1Q 1R 1W 2B 2P 2Q 3D 3E 4B 4C 4F 4K 5B 5F 5M 5N
    6C 6D 6H 6K 6M 6N 6Q 6T 6U 6W 7A 7B 7C 7D 7E 7P 7Q 7V 7W 8C 8D 8E 8K 8M 8N
    9D 9E 9H 11D 11Q 11W 12A 12B 12P 14A 14B`.split(/\s+/)],
  ['transjabodetabek', 'B11 B21 B25 B41 B51 D11 D21 D41 P11 S11 S21 S22 S61 T11 T12 T31'.split(' ')],
]) {
  for (const code of codes) approved.set(code, tier)
}
const review = new Set(['B08047P', 'B08048P', 'B08301P', 'B08302P'])

// Computed from active stops.txt rows of the 2026-11-20 feed in stop_id order.
// Float64 bytes distinguish genuine five-decimal source values from lost precision.
const sourceSignature = '9471219ba6be84e960f030a70273cd527911d29e2f9d92fba127fef960ff40e7'

function checkRoutes(p) {
  const id = p.stop_id
  for (const field of ['served_routes', 'boardable_routes', 'dropoff_only_routes', 'weekend_only_routes']) {
    const codes = p[field]
    assert(Array.isArray(codes), `${id}: ${field}`)
    assert.deepEqual(codes, [...new Set(codes)].sort(), `${id}: urutan atau duplikasi ${field}`)
    for (const r of codes) {
      assert(approved.has(r) && p.served_routes.includes(r), `${id}: rute tidak diizinkan ${r}`)
    }
  }
  assert(p.served_routes.length > 0, id)
  assert.deepEqual([...p.boardable_routes, ...p.dropoff_only_routes].sort(), p.served_routes, id)
  assert.equal(p.is_boardable, p.boardable_routes.length > 0, id)
  const tiers = routes => [...new Set(routes.map(r => approved.get(r)))].sort()
  assert.deepEqual(p.served_tiers, tiers(p.served_routes), id)
  assert.deepEqual(p.boardable_tiers, tiers(p.boardable_routes), id)
  assert.deepEqual(p.brt_main_corridors, p.boardable_routes.filter(r => main.has(r)), id)
}

export function validateTjData(data) {
  assert.equal(data.type, 'FeatureCollection')
  assert(Array.isArray(data.features))
  const signature = createHash('sha256')
  const stops = new Map()
  const parents = new Set()
  const routes = new Set()
  let previous = ''
  for (const feature of data.features) {
    const { properties: p, geometry } = feature
    assert.equal(feature.type, 'Feature')
    assert.equal(geometry.type, 'Point')
    const id = p.stop_id
    assert(typeof id === 'string' && id.trim() && id > previous, `ID kosong, duplikat atau tidak berurutan: ${id}`)
    previous = id
    assert(typeof p.stop_name === 'string' && p.stop_name.trim(), id)
    assert(typeof p.parent_station === 'string' && p.parent_station.trim() === p.parent_station, id)
    assert.equal(p.cluster_id, p.parent_station || id, id)
    assert(['', '0'].includes(p.location_type), id)
    assert.equal(p.estimate_mode, 'euclidean', id)
    assert(Array.isArray(geometry.coordinates) && geometry.coordinates.length === 2, id)
    const [lon, lat] = geometry.coordinates
    assert(Number.isFinite(lon) && lon >= 106.2 && lon <= 107.35, id)
    assert(Number.isFinite(lat) && lat >= -6.95 && lat <= -5.85, id)
    const bytes = Buffer.alloc(16)
    bytes.writeDoubleLE(lon, 0)
    bytes.writeDoubleLE(lat, 8)
    signature.update([id, p.parent_station, p.location_type, p.stop_name].join('|') + '\n').update(bytes)
    checkRoutes(p)
    for (const r of p.served_routes) routes.add(r)
    if (p.parent_station && p.brt_main_corridors.length) parents.add(p.parent_station)
    stops.set(id, p)
  }

  // A parent can be established by a different child later in the collection.
  for (const [id, p] of stops) {
    assert(!stops.has(p.parent_station), `${id}: induk juga titik aktif`)
    const verified = parents.has(p.parent_station)
    assert.equal(p.facility_verified_brt, verified, id)
    assert.equal(p.facility_weight, verified ? 1 : 0.6, id)
    assert.equal(p.needs_review, review.has(id), id)
    assert.equal(p.needs_review, !p.parent_station && p.brt_main_corridors.length > 0, id)
    if (p.needs_review) {
      assert(typeof p.review_reason === 'string' && p.review_reason.trim(), id)
      assert.equal(p.facility_weight, 0.6, id)
    } else assert.equal(p.review_reason, null, id)
  }
  for (const id of review) assert(stops.has(id), id)
  assert.equal(routes.size, 105)
  assert.equal(parents.size, 248)
  assert.equal(stops.size, 2843)
  assert.equal(signature.digest('hex'), sourceSignature, 'ID, nama, induk, tipe atau presisi koordinat berubah')
  return { stops: stops.size, routes: routes.size, parents: parents.size }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = new URL('../public/data/tj-stops.geojson', import.meta.url)
  const { stops, routes, parents } = validateTjData(JSON.parse(readFileSync(file, 'utf8')))
  console.log(`TJ valid. ${stops} ID, ${routes} rute, ${parents} induk BRT.`)
}
