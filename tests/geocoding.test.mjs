import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseAddresses, searchAddress } from '../src/lib/geocoding.ts'

test('urutkan Jabodetabek sebelum Jawa dan wilayah lain serta saring koordinat rusak', () => {
  const place = (display_name, lat, lon) => ({ display_name, lat, lon })
  const results = parseAddresses([
    place('Medan', '3.6', '98.7'),
    place('Surabaya', '-7.25', '112.75'),
    place('Sukatani', '-6.41', '106.86'),
    place('Koordinat terbalik', '106.86', '-6.41'),
    place('Rusak', '', '106'),
    place('Di luar peta', '-2.6', '140.6'),
    null,
  ])
  assert.deepEqual(
    results.map((r) => r.name),
    ['Sukatani', 'Surabaya', 'Medan'],
  )
  assert.deepEqual(results[0].point, [106.86, -6.41])
  assert.throws(() => parseAddresses({ error: 'Batas permintaan' }))
})

test('batalkan kueri lama, tunda pengiriman, batasi negara dan pakai ulang hasil', async (t) => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url) => {
    calls.push(url)
    return Response.json([{ display_name: 'Depok', lon: '106.82', lat: '-6.39' }])
  })
  const stale = new AbortController()
  const first = searchAddress('Dep', stale.signal)
  stale.abort()
  const signal = new AbortController().signal
  const current = searchAddress('Depok', signal)
  assert.equal(calls.length, 0)
  await assert.rejects(first, { name: 'AbortError' })
  assert.deepEqual(await current, [{ name: 'Depok', point: [106.82, -6.39] }])
  await searchAddress(' depok ', signal)
  assert.equal(calls.length, 1)
  const params = calls[0].searchParams
  assert.equal(params.get('q'), 'Depok')
  assert.equal(params.get('countrycodes'), 'id')
  assert.equal(params.get('bounded'), '0')
  assert.ok(params.get('viewbox'))
})
