import { firstRejection, inBounds, outsideMessage } from './coverage.ts'
import type { Position } from 'geojson'
import { cleanLabel, labelLimit } from './compare/shareUrl.ts'

export type Locations = {
  a: Position
  b: Position | null
  modes: string[]
  extra?: Position[]
  labels?: string[]
}

export type Favorite = Locations & {
  id: string
  name: string
  updatedAt: string
}

const dbName = 'transitscope'
const storeName = 'favorites'
const dbVersion = 2
const backupVersion = 1
export const maxBackupBytes = 5 * 1024 * 1024
export const maxBackupEntries = 5000

export function checkBackupSize(bytes: number) {
  if (bytes > maxBackupBytes) throw new RangeError('Ukuran cadangan melebihi 5 MB.')
}

export const nameLimit = 80

function openDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(dbName, dbVersion)
    let blocked = false
    request.onblocked = () => {
      blocked = true
      reject(new RangeError('Tutup tab Jangkau lain lalu coba lagi.'))
    }
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(storeName)) db.createObjectStore(storeName, { keyPath: 'id' })
      if (!db.objectStoreNames.contains('addresses')) db.createObjectStore('addresses')
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => (blocked ? request.result.close() : resolve(request.result))
  })
}

export function result<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export async function transaction<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => Promise<T>,
  target: 'favorites' | 'addresses' = storeName,
) {
  const db = await openDatabase()
  try {
    const tx = db.transaction(target, mode)
    const done = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
    })
    // Wait for commit, since quota errors can follow a successful request.
    const [value] = await Promise.all([run(tx.objectStore(target)), done])
    return value
  } finally {
    db.close()
  }
}

function validPoint(p: unknown): p is Position {
  return (
    Array.isArray(p) &&
    p.length === 2 &&
    p.every(Number.isFinite)
  )
}

function checkedName(name: unknown) {
  if (typeof name !== 'string' || !name.trim() || name.trim().length > nameLimit) {
    throw new RangeError('Masukkan nama favorit sepanjang 1 sampai 80 karakter.')
  }
  return name.trim()
}

function checkRecord(input: unknown, existing = false): Favorite {
  if (!input || typeof input !== 'object') throw new RangeError('Isi favorit tidak valid.')
  const { id, name, a, b, modes, extra, labels, updatedAt } = input as Partial<Favorite>
  if (
    typeof id !== 'string' ||
    !id.trim() ||
    !validPoint(a) ||
    !(b === null || validPoint(b)) ||
    (extra !== undefined &&
      (!b || !Array.isArray(extra) || extra.length > 3 || !Array.from(extra).every(validPoint))) ||
    (labels !== undefined &&
      (!Array.isArray(labels) ||
        labels.length !== (b ? 2 : 1) + (extra?.length ?? 0) ||
        !Array.from(labels).every((label) => typeof label === 'string' && [...label].length <= labelLimit))) ||
    typeof updatedAt !== 'string' ||
    !Number.isFinite(Date.parse(updatedAt)) ||
    !Array.isArray(modes) ||
    !modes.length ||
    !Array.from(modes).every((m) => typeof m === 'string' && m.trim()) ||
    new Set(modes).size !== modes.length
  ) {
    throw new RangeError('Data favorit tidak lengkap atau koordinat tidak valid.')
  }
  const points = [a, b, ...(extra ?? [])]
  if (existing) {
    if (points.some(point => point && !inBounds(point))) throw new RangeError(outsideMessage)
  } else {
    const message = firstRejection(points)
    if (message) throw new RangeError(message)
  }
  return {
    id,
    name: checkedName(name),
    a,
    b,
    modes,
    ...(extra && { extra }),
    ...(labels && { labels: labels.map(label => cleanLabel(label)) }),
    updatedAt: new Date(updatedAt).toISOString(),
  }
}

export function listFavorites(reportSkipped?: (count: number) => void): Promise<Favorite[]> {
  return transaction('readonly', async (store) => {
    const rows: Favorite[] = []
    const records = await result(store.getAll())
    for (const raw of records) {
      try { rows.push(checkRecord(raw, true)) } catch { continue }
    }
    reportSkipped?.(records.length - rows.length)
    return rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  })
}

export async function saveFavorite(name: string, locations: Locations) {
  const favorite = checkRecord({
    ...locations,
    id: crypto.randomUUID(),
    name,
    updatedAt: new Date().toISOString(),
  })
  await transaction('readwrite', (store) => result(store.add(favorite)))
  return favorite
}

export async function renameFavorite(id: string, name: string) {
  const cleanName = checkedName(name)
  await transaction('readwrite', async (store) => {
    const item: Favorite | undefined = await result(store.get(id))
    if (!item) throw new RangeError('Favorit ini sudah dihapus. Buka lagi daftar Favorit.')
    await result(store.put(checkRecord({ ...item, name: cleanName, updatedAt: new Date().toISOString() }, true)))
  })
}

export function deleteFavorite(id: string) {
  return transaction('readwrite', (store) => result(store.delete(id)))
}

export async function exportBackup(reportSkipped?: (count: number) => void) {
  const favorites = await listFavorites(reportSkipped)
  return JSON.stringify({ format: 'Jangkau', version: backupVersion, favorites }, null, 2)
}

export async function importBackup(json: string) {
  checkBackupSize(new TextEncoder().encode(json).byteLength)
  const backup = JSON.parse(json, (key, value) => {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype')
      throw new RangeError('Berkas cadangan berisi properti yang tidak diizinkan.')
    return value
  })
  if (
    (backup?.format !== 'Jangkau' && backup?.format !== 'TransitScope') ||
    backup.version !== backupVersion ||
    !Array.isArray(backup.favorites)
  ) {
    throw new RangeError('Pilih berkas cadangan Jangkau versi 1.')
  }
  if (backup.favorites.length > maxBackupEntries)
    throw new RangeError('Maksimal 5.000 favorit per berkas cadangan.')
  const favorites: Favorite[] = backup.favorites.map((item: unknown) => checkRecord(item))
  if (new Set(favorites.map((f) => f.id)).size !== favorites.length) {
    throw new RangeError('Favorit yang sama tercatat dua kali di berkas ini. Pilih cadangan lain.')
  }
  return transaction('readwrite', async (store) => {
    const ids = new Set(await result(store.getAllKeys()))
    const additions = favorites.filter((item) => !ids.has(item.id))
    await Promise.all(additions.map((item) => result(store.add(item))))
    return { added: additions.length, skipped: favorites.length - additions.length }
  })
}
