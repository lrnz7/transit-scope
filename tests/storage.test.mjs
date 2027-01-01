import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import { islandMessage, waterMessage } from '../src/lib/coverage.ts'
import { test } from 'node:test'
import {
  listFavorites,
  saveFavorite,
  renameFavorite,
  deleteFavorite,
  exportBackup,
  importBackup,
} from '../src/lib/storage.ts'

const single = { a: [106.8, -6.2], b: null, modes: ['KRL'] }
const pair = { ...single, b: [106.82, -6.3], modes: ['KRL', 'MRT'] }

test('ekspor, hapus, pemulihan dan konflik ID dalam IndexedDB', async () => {
  const home = await saveFavorite('  Rumah  ', single)
  const both = await saveFavorite('A vs B', pair)
  const backup = await exportBackup()
  const decoded = JSON.parse(backup)
  assert.equal(decoded.version, 1)
  assert.equal(decoded.format, 'Jangkau')
  assert.equal(decoded.favorites.length, 2)
  assert.equal(home.name, 'Rumah')
  await deleteFavorite(both.id)
  await renameFavorite(home.id, 'Rumah baru')
  assert.deepEqual(await importBackup(backup), { added: 1, skipped: 1 })
  const restored = await listFavorites()
  assert.equal(restored.find((r) => r.id === home.id).name, 'Rumah baru')
  assert.deepEqual(
    restored.find((r) => r.id === both.id),
    both,
  )
  assert.deepEqual(await importBackup(backup), { added: 0, skipped: 2 })
  await deleteFavorite(home.id)
  await deleteFavorite(both.id)
  await assert.rejects(renameFavorite(both.id, 'Lama'))
  assert.deepEqual(await listFavorites(), [])
})

test('cadangan TransitScope versi 1 tetap bisa dipulihkan di Jangkau', async () => {
  const item = await saveFavorite('Rumah lama', single)
  await deleteFavorite(item.id)
  const legacy = JSON.stringify({ format: 'TransitScope', version: 1, favorites: [item] })
  assert.deepEqual(await importBackup(legacy), { added: 1, skipped: 0 })
  assert.deepEqual(await listFavorites(), [item])
  await deleteFavorite(item.id)
})

test('tolak seluruh backup jika ada satu entri salah, tanpa mengubah data lama', async () => {
  const old = await saveFavorite('Awal', single)
  const first = { ...old, id: 'new' }
  for (const change of [
    { a: [-6, 106] },
    { b: [5] },
    { modes: [] },
    { name: '  ' },
    { id: 'new' },
    { updatedAt: 'x' },
  ]) {
    const invalid = JSON.stringify({
      format: 'TransitScope',
      version: 1,
      favorites: [first, { ...old, id: 'two', ...change }],
    })
    await assert.rejects(importBackup(invalid))
    assert.deepEqual(await listFavorites(), [old])
  }
  for (const text of ['{', '[]', '{}', '{"format":"TransitScope","version":2,"favorites":[]}']) {
    await assert.rejects(importBackup(text))
  }
  await assert.rejects(saveFavorite('  ', pair))
  await assert.rejects(renameFavorite(old.id, 'x'.repeat(81)))
  assert.deepEqual(await listFavorites(), [old])
  await deleteFavorite(old.id)
})

test('favorit lima pin dan label bertahan saat ekspor dan impor', async () => {
  const extra = [
    [106.7, -6.25],
    [106.8, -6.25],
    [106.9, -6.25],
  ]
  const labels = ['Kos A', 'Kos B', '', '', 'Kos E']
  const item = await saveFavorite('Kos', { ...pair, extra, labels })
  const backup = await exportBackup()
  await deleteFavorite(item.id)
  await importBackup(backup)
  assert.deepEqual(
    (await listFavorites()).find((row) => row.id === item.id),
    item,
  )
  await assert.rejects(saveFavorite('Enam', { ...pair, extra: [...extra, pair.a] }))
  await assert.rejects(saveFavorite('Label', { ...pair, labels }))
  await deleteFavorite(item.id)
})

test('B05/B09: batas cakupan dan isolasi baris rusak', async () => {
  const good = await saveFavorite('Valid', single)
  const outside = [110, -6]
  for (const change of [{ a: outside }, { b: outside }, { extra: [outside] }]) {
    await assert.rejects(saveFavorite('Luar', { ...pair, ...change }), RangeError)
    await assert.rejects(importBackup(JSON.stringify({
      format: 'Jangkau', version: 1, favorites: [{ ...good, ...pair, ...change }],
    })), RangeError)
  }
  const { transaction, result } = await import('../src/lib/storage.ts')
  await transaction('readwrite', store => Promise.all(
    [{ updatedAt: null }, { updatedAt: 'invalid' }, { modes: 1 }, { labels: [2] }, { a: outside }]
      .map((change, i) => result(store.add({ ...good, id: String(i), ...change }))),
  ))
  const counts = []
  assert.deepEqual(await listFavorites(n => counts.push(n)), [good])
  const backup = JSON.parse(await exportBackup(n => counts.push(n)))
  assert.deepEqual(backup.favorites, [good])
  assert.deepEqual(counts, [5, 5])
})

test('Impor memeriksa properti terlarang di semua tingkat dan batas berkas', async () => {
  const { maxBackupBytes, maxBackupEntries } = await import('../src/lib/storage.ts')
  const backup = { format: 'Jangkau', version: 1, favorites: [] }
  for (const key of ['__proto__', 'constructor', 'prototype']) {
    for (const extra of [{ [key]: 1 }, { metadata: [{ [key]: 1 }] }]) {
      await assert.rejects(importBackup(JSON.stringify({ ...backup, ...extra })), /properti/)
    }
  }
  await assert.rejects(importBackup(JSON.stringify({
    ...backup, favorites: Array(maxBackupEntries + 1).fill(null),
  })), /5.000/)
  await assert.rejects(importBackup(JSON.stringify({
    ...backup, description: 'é'.repeat(maxBackupBytes / 2),
  })), /5 MB/)
})

test('simpan dan impor menilai seluruh pin, termasuk lokasi jauh dan pin lama di laut', async () => {
  const distant = { ...pair, extra: [[107.063, -6.467]] }
  const item = await saveFavorite('Jonggol', distant)
  const backup = favorites => JSON.stringify({ format: 'Jangkau', version: 1, favorites })
  await deleteFavorite(item.id)
  await importBackup(backup([item]))
  assert.deepEqual((await listFavorites()).find(row => row.id === item.id).extra, distant.extra)
  for (const [point, message] of [[[106.8, -6], waterMessage], [[106.92, -6.1], waterMessage],
    [[106.734901, -6.0335295], islandMessage]]) {
    const invalid = { ...item, id: 'test', extra: [point] }
    const error = { name: 'RangeError', message }
    await assert.rejects(saveFavorite('Laut', { ...pair, extra: [point] }), error)
    await assert.rejects(importBackup(backup([item, invalid])), error)
  }
  await deleteFavorite(item.id)
})
