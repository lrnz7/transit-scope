import { test } from 'node:test'
import assert from 'node:assert/strict'
import { viewportFailed } from '../src/lib/tileStatus.ts'
import { fetchRailFile } from '../src/lib/railSnapshot.ts'
import { supportsPopover } from '../src/lib/popover.ts'

test('B07: tile buffer, zoom lama dan permintaan tertunda', () => {
  const view = { left: 1, top: 1, bottom: 2, right: 2.2 }
  const tile = { x: 1, y: 1, z: 10, failed: true }
  const other = { ...tile, x: 2 }
  const buffer = [{ ...tile, failed: false, x: 0 }, { ...tile, failed: false, z: 9 }]
  assert.equal(viewportFailed(buffer, 10, view), false)
  assert.equal(viewportFailed([...buffer, tile, other], 10, view), true)
  for (const failed of [undefined, false])
    assert.equal(viewportFailed([tile, { ...other, failed }], 10, view), false)
})

test('B08: browser dengan metode popover tetapi tanpa selector', t => {
  globalThis.HTMLElement = class { showPopover() {} }
  globalThis.document = { querySelector() { throw new SyntaxError() } }
  t.after(() => { delete globalThis.HTMLElement; delete globalThis.document })
  assert.equal(supportsPopover(), false)
})

test('B10: ulangi dengan integritas yang sama di luar cache lama', async t => {
  const snapshot = { stations: 'sha256-a', walking: 'sha256-b' }
  const signal = new AbortController().signal
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.integrity, snapshot[url.split('?')[0]])
    if (!url.includes('?refresh=')) throw new TypeError('integrity mismatch')
    assert.equal(options.cache, 'reload')
    return new Response('ok')
  })
  for (const kind of Object.keys(snapshot)) {
    const response = await fetchRailFile(kind, kind, signal, snapshot)
    assert.equal(await response.text(), 'ok')
  }
  assert.equal(fetch.mock.callCount(), 4)
})
