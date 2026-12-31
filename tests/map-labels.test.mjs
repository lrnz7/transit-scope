import assert from 'node:assert/strict'
import test from 'node:test'
import { selectedPosition, visibleLabels } from '../src/lib/mapLabels.ts'

const rect = (left, top, right, bottom) => ({ left, top, right, bottom })

test('Nama panjang tetap di atas kontrol zoom pada layar 320 px', () => {
  const label = { width: 224, height: 32 }
  const panels = [rect(262, 182, 308, 376), rect(0, 384, 320, 568)]
  const box = selectedPosition(160, 230, label, panels, 320, 568)
  assert.deepEqual(box, rect(48, 142, 272, 174))
  assert.equal(selectedPosition(160, 230, label, [rect(0, 0, 320, 568)], 320, 568), undefined)
  assert.equal(selectedPosition(-1, 230, label, [], 320, 568), undefined)
})

test('Prioritas mengikuti urutan label, label tersembunyi tidak memesan ruang', () => {
  const chosen = rect(10, 80, 110, 108)
  const hub = rect(90, 80, 180, 108)
  const other = rect(114, 80, 220, 108)
  assert.deepEqual(visibleLabels([chosen, hub, other], [], 320, 568), [true, false, true])
  assert.deepEqual(visibleLabels([hub, chosen, other], [], 320, 568), [true, false, false])
})

test('Label menghindari kontrol, lembar bawah dan tepi layar dengan jarak 4 px', () => {
  const panels = [rect(260, 100, 310, 330), rect(0, 400, 320, 568), rect(0, 0, 0, 0)]
  const labels = [
    rect(2, 20, 100, 40), rect(4, 4, 120, 40), rect(250, 50, 318, 82),
    rect(185, 120, 257, 150), rect(180, 120, 256, 150),
    rect(40, 374, 120, 403), rect(40, 374, 120, 396),
  ]
  assert.deepEqual(visibleLabels(labels, panels, 320, 568),
    [false, true, false, false, true, false, true])
})
