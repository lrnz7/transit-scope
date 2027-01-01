import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { classifyCoverage, islandMessage, waterMessage } from '../src/lib/coverage.ts'
import { addressKey, readAddresses, updateAddresses } from '../src/lib/savedAddresses.ts'

const home = { name: 'Rumah', point: [106.83, -6.2] }
const work = { name: 'Kantor', point: [106.88145, -6.110601] }
const save = address => updateAddresses({ type: 'save', address })
const remove = address => updateAddresses({ type: 'delete', address })

function storage(t, raw = null) {
  globalThis.indexedDB = new IDBFactory()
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
    removeItem(key) {
      assert.equal(key, addressKey)
      raw = null
    },
    setItem(key, value) {
      assert.equal(key, addressKey)
      raw = value
    },
  }
  Object.defineProperty(globalThis, 'localStorage', { value: store, configurable: true })
  return store
}

test('simpan hanya nama dan titik, tolak nama ganda dan hapus satu alamat', async t => {
  storage(t)
  assert.deepEqual((await readAddresses()).items, [])
  await save({ ...home, name: '  Rumah  ', query: 'tidak disimpan' })
  await save(work)
  await assert.rejects(() => save({ ...work, name: 'rumah' }), /sudah dipakai/)
  assert.deepEqual((await readAddresses()).items, [work, home])
  await assert.rejects(() => remove({ ...home, point: work.point }), /sudah berubah/)
  await remove(home)
  assert.deepEqual((await readAddresses()).items, [work])
})

test('baca dan tulis menyaring bentuk, nama, urutan koordinat dan batas peta', async t => {
  const invalid = [
    null, [], 'alamat', {}, { ...home, name: 4 }, { ...home, name: '   ' },
    { ...home, name: 'a'.repeat(81) }, { ...home, name: 'A\u200bB' },
    ...[[106], [-6.2, 106.83], [106, -6, 1], ['106', -6], [106, null], [121, 0],
      [105, -13], [NaN, 0], [105, Infinity]].map(point => ({ name: 'Rusak', point })),
  ]
  storage(t, JSON.stringify({ version: 1, addresses: [...invalid, home, home] }))
  assert.ok((await readAddresses()).warning)
  assert.deepEqual((await readAddresses()).items, [home])
  for (const address of invalid) await assert.rejects(() => save(address), RangeError)
  await save(work)
  assert.deepEqual(await readAddresses(), { items: [work, home] })
})

test('JSON rusak tidak menghalangi simpan baru, versi lebih baru tidak ditimpa', async t => {
  const store = storage(t)
  for (const raw of ['{', 'null', '[]', '{}', '{"version":1,"addresses":{}}']) {
    store.setItem(addressKey, raw)
    assert.deepEqual((await readAddresses()).items, [])
    assert.ok((await readAddresses()).warning)
    assert.equal(store.getItem(addressKey), raw)
  }
  await save(home)
  assert.deepEqual((await readAddresses()).items, [home])
  const newer = JSON.stringify({ version: 2, addresses: [work] })
  store.setItem(addressKey, newer)
  await assert.rejects(() => save(home), /Perbarui/)
  assert.equal(store.getItem(addressKey), newer)
})

test('migrasi berulang, konflik nama dan kegagalan commit', async t => {
  const raw = JSON.stringify({ version: 1, addresses: [home, null, home, work] })
  const store = storage(t, raw)
  const put = IDBObjectStore.prototype.put
  const failure = t.mock.method(IDBObjectStore.prototype, 'put', function (...args) {
    const request = put.apply(this, args)
    request.addEventListener('success', () => this.transaction.abort())
    return request
  })
  assert.equal((await readAddresses()).readOnly, true)
  assert.equal(store.getItem(addressKey), raw)
  await assert.rejects(save(home), /Penyimpanan/)
  failure.mock.restore()
  assert.deepEqual((await readAddresses()).items, [home, work])
  assert.equal(store.getItem(addressKey), null)
  store.setItem(addressKey, JSON.stringify({ version: 1, addresses: [{ ...work, name: 'rumah' }] }))
  assert.deepEqual((await readAddresses()).items, [home, work])
  assert.equal(store.getItem(addressKey), null)
  await assert.rejects(save({ ...work, point: [110, -6] }), RangeError)
})

test('IndexedDB diblokir mempertahankan alamat lama untuk dibaca', async t => {
  const raw = JSON.stringify({ version: 1, addresses: [home] })
  const store = storage(t, raw)
  t.mock.method(indexedDB, 'open', () => { throw new DOMException('', 'SecurityError') })
  const book = await readAddresses()
  assert.deepEqual(book.items, [home])
  assert.ok(book.readOnly && book.warning)
  await assert.rejects(save(work), /Penyimpanan/)
  assert.equal(store.getItem(addressKey), raw)
})

test('gagal tulis setelah migrasi tidak mengubah daftar', async t => {
  storage(t)
  await save(home)
  t.mock.method(IDBObjectStore.prototype, 'put', () => {
    throw new DOMException('', 'QuotaExceededError')
  })
  await assert.rejects(save(work), /Penyimpanan/)
  await assert.rejects(remove(home), /Penyimpanan/)
  assert.deepEqual((await readAddresses()).items, [home])
})

test('Nama buku alamat tidak menjadi label tautan lokasi', async t => {
  storage(t)
  await save(home)
  const { encodeShareUrl, decodeShareUrl } = await import('../src/lib/compare/shareUrl.ts')
  const [address] = (await readAddresses()).items
  const url = new URL(encodeShareUrl('https://example.org/', {
    mode: 'rel', pins: [{ ...address, label: '' }],
  }))
  assert.ok(!url.href.includes(home.name))
  assert.deepEqual(decodeShareUrl(url.search).pins, [{ point: home.point, label: '' }])
})

test('alamat lama tetap bisa dihapus, penyimpanan titik terpencil ditolak', async t => {
  const address = { ...home, point: [106.8, -6] }
  storage(t, JSON.stringify({ version: 1, addresses: [address] }))
  assert.deepEqual((await readAddresses()).items, [address])
  await assert.rejects(save(address), { name: 'RangeError', message: waterMessage })
  await remove(address)
  assert.deepEqual((await readAddresses()).items, [])
})

test('Kantor lama di perairan dan alamat pulau tetap bisa dibaca dan dihapus', async t => {
  const old = [{ ...work, point: [106.92, -6.1] }, { name: 'Pulau', point: [106.734901, -6.0335295] }]
  storage(t, JSON.stringify({ version: 1, addresses: old }))
  assert.equal(classifyCoverage(work.point), 'covered')
  assert.equal(classifyCoverage(old[0].point), 'water')
  assert.deepEqual((await readAddresses()).items, old)
  await assert.rejects(save(old[0]), { name: 'RangeError', message: waterMessage })
  await assert.rejects(save(old[1]), { name: 'RangeError', message: islandMessage })
  for (const address of old) await remove(address)
  assert.deepEqual((await readAddresses()).items, [])
  await save({ name: 'Jonggol', point: [107.063, -6.467] })
  assert.equal((await readAddresses()).items[0].name, 'Jonggol')
})
