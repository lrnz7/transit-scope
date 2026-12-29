import test from 'node:test'
import manifest from '../scripts/dataset-manifest.json' with { type: 'json' }
import { readFileSync } from 'node:fs'
import { nearestGate } from '../src/lib/saw.ts'
import assert from 'node:assert/strict'
import { validateRoads } from '../scripts/validate-geojson.mjs'

const point = [106.8, -6.2]
const line = [point, [106.9, -6.3]]
const collection = (type, coordinates, properties = { id: 'x', name: 'Uji' }) => ({
  type: 'FeatureCollection',
  features: [{ type: 'Feature', geometry: { type, coordinates }, properties }],
})

test('gerbang memerlukan nama, ID unik dan koordinat lon/lat', () => {
  const data = collection('Point', point)
  assert.equal(validateRoads(data, 'toll-gates'), 1)
  data.features.push(data.features[0])
  assert.throws(() => validateRoads(data, 'toll-gates'))
  assert.throws(() => validateRoads(collection('Point', point, { id: 'x' }), 'toll-gates'))
  assert.throws(() => validateRoads(collection('Point', [...point].reverse()), 'toll-gates'))
})

test('arteri menerima garis tunggal atau jamak dan memeriksa setiap ruas', () => {
  const check = (type, coords) =>
    validateRoads(collection(type, coords, { id: 'x' }), 'arterial-roads')
  assert.equal(check('LineString', line), 1)
  assert.equal(check('MultiLineString', [line, line]), 1)
  assert.throws(() => check('MultiLineString', [line, []]))
  assert.throws(() => check('LineString', [point, point]))
  assert.throws(() => check('Point', point))
})

test('nama gerbang kosong atau berupa ID tidak bocor ke label dan tidak mengubah hasil', () => {
  const origin = [106.802, -6.201]
  const gate = collection('Point', point, { id: 'node/123', name: 'Tol Uji' }).features[0]
  const reference = nearestGate(origin, [gate])
  assert.equal(reference.name, 'Tol Uji')
  for (const id of ['node/123', 'way/456']) {
    for (const name of [null, '', '   ', id, ' relation/789 ']) {
      const properties = { id, name }
      const result = nearestGate(origin, [{ ...gate, properties }])
      assert.deepEqual(result, { ...reference, name: 'Akses masuk tol tanpa nama' })
      assert.deepEqual(properties, { id, name })
    }
  }
})

test('cakupan jalan utama membatasi label tanpa mengubah jarak untuk SAW', async () => {
  const { arterialLabel } = await import('../src/lib/distance.ts')
  const outside = 'Di luar cakupan jalan utama'
  const [s, w, n, e] = manifest.find(entry => entry.id === 'arterial-roads').bbox
  const gates = JSON.parse(readFileSync(new URL('../public/data/toll-gates.geojson', import.meta.url)))
  for (const { geometry: { coordinates: [x, y] } } of gates.features)
    assert(Math.min(x - w, e - x, y - s, n - y) >= 0.03 - 1e-10)
  for (const pin of [[w - 0.00001, s], [e + 0.00001, n], [w, s - 0.00001], [e, n + 0.00001]])
    assert.equal(arterialLabel(pin, 19000), outside)
  for (const pin of [point, [w, s], [e, n], [106.7883, -6.8584]])
    assert.equal(arterialLabel(pin, 200), 'Jalan utama 200 m')
})

test('rincian potongan jalan utama mengikuti batas dan koreksi SAW', async () => {
  const { arterialDetail } = await import('../src/lib/distance.ts')
  const { saw } = await import('../src/lib/saw.ts')
  const label = (meters, pin = point) => arterialDetail(pin, meters, saw(0, 52, 50, meters))
  assert.match(label(250), /tanpa potongan hingga 250 m/)
  assert.match(label(1125), /potongan 12,5%, naik linear dari 0% di 250 m hingga 25% di 2.000 m/)
  assert.match(label(2000), /potongan maks. 25% mulai 2.000 m/)
  assert.equal(label(18237, [106.1, -6.9]),
    'Di luar cakupan jalan utama (sementara pakai potongan maks. 25%)')
  assert.doesNotMatch(label(1125, [106.1, -6.2]), /maks/)
})

test('ekor ruas arteri boleh melewati kotak, batas gerbang tetap berlaku', () => {
  const tail = [107.43717, -6.3]
  validateRoads(collection('LineString', [[107.36, -6.3], tail]), 'arterial-roads')
  assert.throws(() => validateRoads(collection('Point', tail), 'toll-gates'))
  assert.throws(() => validateRoads(collection('LineString', [point, [108, -6.3]]), 'arterial-roads'))
})
