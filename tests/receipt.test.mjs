import test from 'node:test'
import assert from 'node:assert/strict'
import { intersects, wrapText } from '../src/lib/compare/receipt/layout.ts'
import { project } from '../src/lib/compare/receipt/diagram.ts'
import { buildReceipt } from '../src/lib/compare/receipt/builder.ts'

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
      const pins = Array.from({ length: count }, () => ({ slot: 'A', label: name, nearest: { name, distance: '200 m' } }))
      const rows = Array.from({ length: 6 }, () => ({ key: 'nearest', name, values: pins.map(() => name) }))
      return buildReceipt(ctx, { pins, rows, winners: {}, title: 'Rel', verdict: name, caveats: [] }, [], new Date()).height
    }
    assert.ok(height('A') >= 1350)
    assert.ok(height('W'.repeat(100)) > height('A'))
  }
})
