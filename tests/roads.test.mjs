import test from 'node:test'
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
