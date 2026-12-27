import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addressKey, readAddresses, updateAddresses } from '../src/lib/savedAddresses.ts'

const home = { name: 'Rumah', point: [106.83, -6.2] }
const work = { name: 'Kantor', point: [106.92, -6.1] }
const save = address => updateAddresses({ type: 'save', address })
const remove = address => updateAddresses({ type: 'delete', address })

function storage(t, raw = null) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else delete globalThis.localStorage
  })
  const store = {
    getItem(key) {
      assert.equal(key, addressKey)
      return raw
    },
    setItem(key, value) {
      assert.equal(key, addressKey)
      raw = value
    },
  }
  Object.defineProperty(globalThis, 'localStorage', { value: store, configurable: true })
  return store
}

test('simpan hanya nama dan titik, tolak nama ganda dan hapus satu alamat', t => {
  storage(t)
  assert.deepEqual(readAddresses().items, [])
  save({ ...home, name: '  Rumah  ', query: 'tidak disimpan' })
  save(work)
  assert.throws(() => save({ ...work, name: 'rumah' }), /sudah dipakai/)
  assert.deepEqual(readAddresses().items, [work, home])
  assert.throws(() => remove({ ...home, point: work.point }), /sudah berubah/)
  remove(home)
  assert.deepEqual(readAddresses().items, [work])
})

test('baca dan tulis menyaring bentuk, nama, urutan koordinat dan batas peta', t => {
  const invalid = [
    null, [], 'alamat', {}, { ...home, name: 4 }, { ...home, name: '   ' },
    { ...home, name: 'a'.repeat(81) }, { ...home, name: 'A\u200bB' },
    ...[[106], [-6.2, 106.83], [106, -6, 1], ['106', -6], [106, null], [121, 0],
      [105, -13], [NaN, 0], [105, Infinity]].map(point => ({ name: 'Rusak', point })),
  ]
  storage(t, JSON.stringify({ version: 1, addresses: [...invalid, home, home] }))
  assert.ok(readAddresses().warning)
  assert.deepEqual(readAddresses().items, [home])
  for (const address of invalid) assert.throws(() => save(address), RangeError)
  save(work)
  assert.deepEqual(readAddresses(), { items: [work, home] })
})

test('JSON rusak tidak menghalangi simpan baru, versi lebih baru tidak ditimpa', t => {
  const store = storage(t)
  for (const raw of ['{', 'null', '[]', '{}', '{"version":1,"addresses":{}}']) {
    store.setItem(addressKey, raw)
    assert.deepEqual(readAddresses().items, [])
    assert.ok(readAddresses().warning)
    assert.equal(store.getItem(addressKey), raw)
  }
  save(home)
  assert.deepEqual(readAddresses().items, [home])
  const newer = JSON.stringify({ version: 2, addresses: [work] })
  store.setItem(addressKey, newer)
  assert.throws(() => save(home), /Perbarui/)
  assert.equal(store.getItem(addressKey), newer)
})

test('penyimpanan diblokir atau kuota penuh tidak melaporkan simpan berhasil', t => {
  const store = storage(t)
  save(home)
  store.setItem = () => { throw new DOMException('', 'QuotaExceededError') }
  assert.throws(() => save(work), /Penyimpanan/)
  assert.throws(() => remove(home), /Penyimpanan/)
  assert.deepEqual(readAddresses().items, [home])
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true, get() { throw new DOMException('', 'SecurityError') },
  })
  assert.deepEqual(readAddresses().items, [])
  assert.throws(() => save(work), /Penyimpanan/)
})
