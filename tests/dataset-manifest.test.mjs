import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import test from 'node:test'
import manifest from '../scripts/dataset-manifest.json' with { type: 'json' }
import { validateInventory, validateSnapshot } from '../scripts/validate-manifest.mjs'
import { validateBus } from '../scripts/validate-geojson.mjs'

const directory = new URL('../public/data/', import.meta.url)
const entry = id => manifest.find(item => item.id === id)
const read = id => JSON.parse(readFileSync(new URL(entry(id).file, directory)))

test('Inventaris menolak GeoJSON tanpa entri dan berkas produksi yang hilang', () => {
  const files = readdirSync(directory)
  validateInventory(manifest, files)
  assert.throws(() => validateInventory(manifest, [...files, 'extra.geojson']), /di luar manifest: extra.geojson/)
  assert.throws(() => validateInventory(manifest, files.filter(f => f !== 'toll-gates.geojson')),
    /toll-gates.geojson hilang/)
})

test('Jumlah fitur yang berkurang ditolak sebelum pemeriksaan SHA-256', () => {
  const stops = read('bus-brt-stops')
  const snapshot = entry('bus-brt-stops')
  validateSnapshot(snapshot, stops)
  stops.features.pop()
  assert.throws(() => validateSnapshot(snapshot, stops), /bus-brt-stops.geojson: 458 fitur, seharusnya 459/)
})

test('JUTPI menolak peringatan baru, hilang atau bergeser dari Rangkasbitung', () => {
  const data = read('jutpi3')
  const check = () => validateSnapshot(entry('jutpi3'), data)
  check()
  data.warnings.push({ ...data.warnings[0], key: 'NEW' })
  assert.throws(check, /peringatan baru: .*NEW/)
  data.warnings.splice(1)
  assert.throws(check, /peringatan hilang: LL-06>LL-07/)
  data.warnings[0].coordinates[0] += 0.000001
  assert.throws(check, /peringatan berubah: LL-07/)
  delete data.warnings
  assert.throws(check, /peringatan hilang: LL-07, LL-06>LL-07/)
})

test('Bus memeriksa lintasan bersama, relasi dua arah, properti dan koordinat', () => {
  const routes = read('bus-brt-routes')
  const stops = read('bus-brt-stops')
  const check = () => validateBus(routes, stops, 'brt')
  const route = routes.features[0]
  const stop = stops.features[0]
  const { route_short_name, route_long_name, route_color } = route.properties
  route.properties.other_routes.push({ route_id: 'shared', route_short_name, route_long_name, route_color })
  assert.throws(check, /rute tanpa halte: shared/)
  stop.properties.route_ids.push('shared')
  check()
  stop.properties.route_ids.push('unknown')
  assert.throws(check, /rute tidak dikenal unknown/)
  stop.properties.route_ids.pop()
  stop.geometry.coordinates.reverse()
  assert.throws(check, /lon, lat/)
  stop.geometry.coordinates.reverse()
  route.geometry.coordinates[1][0] = Infinity
  assert.throws(check, /lon, lat/)
  delete route.properties.shape_id
  assert.throws(check, /shape_id/)
})

test('manifest arteri menolak batas hilang, terbalik atau tidak lengkap', () => {
  const files = readdirSync(directory)
  for (const bbox of [undefined, [0, 1, 2], [1, 2, 0, 3], [0, 3, 1, 2]]) {
    const entries = manifest.map(item => item.id === 'arterial-roads' ? { ...item, bbox } : item)
    assert.throws(() => validateInventory(entries, files), /bbox/)
  }
})
