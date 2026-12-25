import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { createTjLoader } from '../src/lib/tj.ts'

const data = readFileSync(new URL('../public/data/tj-stops.geojson', import.meta.url))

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
