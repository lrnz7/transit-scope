import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { createTjLoader, tjConnections } from '../src/lib/tj.ts'

const data = readFileSync(new URL('../public/data/tj-stops.geojson', import.meta.url))

test('Garis TJ mengutamakan pemenang, termasuk di luar tiga halte terdekat', () => {
  const nearestStops = [80, 180, 200].map((distanceM, i) => ({ stop_id: String(i), distanceM }))
  for (const winner of [nearestStops[2], { stop_id: '3', distanceM: 350 }]) {
    const lines = tjConnections({ winner, nearestStops })
    assert.deepEqual(lines.map(l => l.stop.stop_id), [winner.stop_id, '0', '1'])
    assert.deepEqual(lines.map(l => l.solid), [true, false, false])
    assert.deepEqual(lines.map(l => l.outside), [false, false, false])
  }
  assert.deepEqual(tjConnections({ winner: nearestStops[0], nearestStops }).map(l => l.stop), nearestStops)
})

test('Garis TJ memakai batas inklusif 1.200 m dan tetap memberi arah tanpa pemenang', () => {
  const stops = [1200, 1200.01, 1500, 1600].map((distanceM, i) => ({ stop_id: String(i), distanceM }))
  const mixed = tjConnections({ winner: stops[0], nearestStops: stops.slice(0, 3) })
  assert.deepEqual(mixed.map(l => l.outside), [false, true, true])
  const outside = tjConnections({ winner: null, nearestStops: stops.slice(1) })
  assert.deepEqual(outside.map(l => l.solid), [true, false, false])
  assert(outside.every(l => l.outside))
  assert.deepEqual(tjConnections({ winner: null, nearestStops: [] }), [])
})

test('Mode rel tidak memuat halte TJ dan aktivasi berulang berbagi satu indeks', async t => {
  const request = t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(url, '/data/tj-stops.geojson')
    return new Response(data)
  })
  const load = createTjLoader()
  assert.equal(request.mock.callCount(), 0)
  const first = load()
  assert.equal(load(), first)
  const index = await first
  assert.equal(await load(), index)
  assert.equal(request.mock.callCount(), 1)
  assert.equal(index.score(-6.39164, 106.82466).winner.stop_id, 'B05702P')
})

test('TJ dapat dimuat ulang setelah gagal jaringan, HTTP, HTML atau koleksi kosong', async t => {
  const request = t.mock.method(globalThis, 'fetch', async () => { throw new TypeError('offline') })
  const load = createTjLoader()
  await assert.rejects(load())
  for (const bad of [new Response('', { status: 404 }), new Response('<html>'),
    Response.json({ type: 'FeatureCollection', features: [] })]) {
    request.mock.mockImplementation(async () => bad)
    await assert.rejects(load())
  }
  request.mock.mockImplementation(async () => new Response(data))
  const index = await load()
  assert.equal(index.score(-6.250507, 106.873562).total, 100)
  assert.equal(request.mock.callCount(), 5)
})
