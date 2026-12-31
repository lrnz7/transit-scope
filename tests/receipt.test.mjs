import test from 'node:test'
import assert from 'node:assert/strict'
import { intersects, wrapText } from '../src/lib/compare/receipt/layout.ts'
import { project } from '../src/lib/compare/receipt/diagram.ts'
import { buildReceipt } from '../src/lib/compare/receipt/builder.ts'
import { walkingStatus } from '../src/lib/walkingStatus.ts'

test('PNG Pegangsaan Dua memuat kedua baris status di dalam kanvas', () => {
  const lines = []
  const ctx = new Proxy({
    measureText: text => ({ width: text.length * 15 }),
    fillText: (text, x, y) => lines.push({ text, x, y }),
  }, { get: (target, key) => target[key] ?? (() => {}) })
  const { summary } = walkingStatus({ state: 'ready', meters: 356,
    outer: { snapMeters: 44.9, reachableNodes: 3, areaM2: 2714, fallbackSnap: false } })
  const pin = { label: 'Pegangsaan Dua', point: [106.91347, -6.15407], slot: 'A', score: 70,
    nearest: { name: 'Pegangsaan Dua', point: [106.914138, -6.157205], distance: '356 m' }, walk: summary }
  const verdict = 'Pegangsaan Dua · 356 m garis lurus'
  const { steps, height } = buildReceipt(ctx, { mode: 'rel', title: 'Kereta', pins: [pin], verdict, caveats: [] }, [], new Date())
  for (const draw of steps) draw(ctx)
  let last = 0
  for (const value of [verdict, 'Akses jalan kaki belum dapat dipastikan.', 'Data jaringan di sekitar stasiun terbatas.']) {
    const { x, y } = lines.find(line => line.text === value)
    assert(x >= 0 && x + ctx.measureText(value).width <= 1080)
    assert(y > last + 26 && y < height - 26)
    last = y
  }
})

test('Wrap memisahkan kata, baris eksplisit dan karakter Unicode tanpa membuang teks', () => {
  const lines = wrapText('Kost A\nRumah Tebet 𠮷𠮷𠮷𠮷𠮷𠮷𠮷', 6, s => [...s].length)
  assert.deepEqual(lines, ['Kost A', 'Rumah', 'Tebet', '𠮷𠮷𠮷𠮷𠮷𠮷', '𠮷'])
  const a = { x: 10, y: 5, w: 20, h: 10 }
  assert.ok(intersects(a, { ...a, x: 29 }))
  assert.ok(!intersects(a, { ...a, y: 15 }))
})

test('Proyeksi diagram menjaga skala 500 m ke utara dan timur di lintang pin', () => {
  const p = [106.82, -6.3]
  const d = 500 * 180 / (Math.PI * 6371008.8)
  const [x, y] = project(p, p, 0.2)
  const [east] = project(p, [p[0] + d / Math.cos(p[1] * Math.PI / 180), p[1]], 0.2)
  const [, north] = project(p, [p[0], p[1] + d], 0.2)
  assert.ok(Math.abs(east - x - 100) < 1e-8 && Math.abs(y - north - 100) < 1e-8)
})

test('Kartu bertambah tinggi untuk nama panjang, termasuk tabel dua dan tiga pin', () => {
  const ctx = { measureText: text => ({ width: text.length * 17 }) }
  for (const count of [1, 2, 3]) {
    function height(name) {
      const pins = Array.from({ length: count }, () => ({
        slot: 'A', label: name, point: [106.69, -6.29], region: 'Kota Tangerang Selatan · Banten',
        nearest: { name, distance: '200 m' },
      }))
      const rows = Array.from({ length: 6 }, () => ({ key: 'nearest', name, values: pins.map(() => name) }))
      return buildReceipt(ctx, { pins, rows, winners: {}, title: 'Rel', verdict: name, caveats: [] }, [], new Date()).height
    }
    assert.ok(height('A') >= 1350)
    assert.ok(height('W'.repeat(100)) > height('A'))
  }
})

test('PNG menempatkan wilayah setelah koordinat dan melewati data yang belum tersedia', () => {
  const lines = []
  const ctx = {
    measureText: text => ({ width: text.length * 8 }),
    fillText: (text, x, y) => lines.push({ text, x, y }),
    fillRect() {},
  }
  const pins = [
    { slot: 'A', label: 'Rumah', point: [106.69, -6.29], region: 'Kota Tangerang Selatan · Banten' },
    { slot: 'B', label: 'Laut', point: [106.85, -6.055], region: 'Di luar cakupan wilayah' },
    { slot: 'C', label: 'Kantor', point: [106.8, -6.25] },
  ]
  const snapshot = { pins, rows: [], winners: {}, title: 'Tol', verdict: 'Seri', caveats: [] }
  const { steps } = buildReceipt(ctx, snapshot, [], new Date())
  for (const step of steps) step(ctx)
  for (const [coords, region] of [
    ['-6.29000, 106.69000', pins[0].region],
    ['-6.05500, 106.85000', pins[1].region],
  ]) {
    const i = lines.findIndex(line => line.text === coords)
    assert(i >= 0)
    const wrapped = lines.slice(i + 1).filter(line => line.x === lines[i].x)
    assert.equal(wrapped.map(line => line.text).join(' '), region)
    assert(wrapped.every(line => line.y > lines[i].y))
  }
  assert.equal(lines.filter(line => line.text === pins[1].region).length, 1)
  assert(lines.every(line => typeof line.text === 'string'))
})
