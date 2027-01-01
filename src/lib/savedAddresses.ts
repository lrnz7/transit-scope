import type { Address } from './geocoding.ts'
import { inBounds, outsideMessage, rejectionMessage } from './coverage.ts'
import { transaction, result } from './storage.ts'

export const addressKey = 'jangkau.addresses.v1'
export const addressNameLimit = 80
const maxAddresses = 50
const storageError = 'Penyimpanan alamat tidak tersedia. Periksa izin dan ruang penyimpanan browser.'
const invalidData = 'Ada data alamat yang tidak dapat dibaca. Hanya alamat yang valid yang muncul.'

function checkedAddress(value: unknown): Address | undefined {
  if (!value || typeof value !== 'object') return
  const { name, point } = value as Partial<Address>
  if (typeof name !== 'string' || !name.trim() || name.length > addressNameLimit ||
      /[\p{Cc}\p{Cf}\p{Cs}]/u.test(name) ||
      !Array.isArray(point) || point.length !== 2) return
  const [lon, lat] = point
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) return
  return { name: name.trim().normalize('NFC'), point: [lon, lat] }
}

export type AddressAction = { type: 'save' | 'delete'; address: Address }
export type Book = { items: Address[]; warning?: string; readOnly?: boolean }

function merge(rows: unknown[]): Book {
  const items: Address[] = []
  const names = new Set<string>()
  for (const row of rows) {
    const item = checkedAddress(row)
    if (!item || !inBounds(item.point) || names.has(item.name.toLowerCase())) continue
    names.add(item.name.toLowerCase())
    items.push(item)
    if (items.length > maxAddresses)
      return { items: items.slice(0, maxAddresses), warning: invalidData, readOnly: true }
  }
  return items.length === rows.length ? { items } : { items, warning: invalidData }
}

function legacy(): Book & { raw?: string } {
  let raw
  try {
    raw = localStorage.getItem(addressKey)
  } catch {
    return { items: [] }
  }
  if (raw === null) return { items: [] }
  try {
    const data = JSON.parse(raw)
    if (data?.version > 1)
      return { items: [], warning: 'Perbarui Jangkau untuk membuka versi data alamat ini.', readOnly: true }
    if (data?.version === 1 && Array.isArray(data.addresses))
      return { ...merge(data.addresses), raw }
  } catch {
    return { items: [], warning: invalidData }
  }
  return { items: [], warning: invalidData }
}

export async function readAddresses(): Promise<Book> {
  const old = legacy()
  try {
    const book = await transaction(old.raw ? 'readwrite' : 'readonly', async store => {
      const rows = await result(store.get('book')) ?? []
      if (!Array.isArray(rows)) throw new Error(invalidData)
      const merged = merge([...rows, ...old.items])
      if (old.raw && !old.readOnly && !merged.readOnly)
        await result(store.put(merged.items, 'book'))
      return merged
    }, 'addresses')
    if (old.raw && !old.readOnly && !book.readOnly) {
      try {
        if (localStorage.getItem(addressKey) === old.raw) localStorage.removeItem(addressKey)
      } catch {
        return { items: book.items, warning: storageError, readOnly: true }
      }
    }
    if (old.warning) book.warning = old.warning
    if (old.readOnly) book.readOnly = true
    return book
  } catch {
    return { items: old.items, warning: storageError, readOnly: true }
  }
}

export async function updateAddresses(action: AddressAction) {
  const address = checkedAddress(action.address)
  if (!address) throw new RangeError('Periksa nama dan koordinat alamat di Jabodetabek.')
  if (!inBounds(address.point)) throw new RangeError(outsideMessage)
  if (action.type === 'save') {
    const message = rejectionMessage(address.point)
    if (message) throw new RangeError(message)
  }
  const book = await readAddresses()
  if (book.readOnly) throw new Error(book.warning)
  try {
    return await transaction('readwrite', async store => {
      const { items } = merge(await result(store.get('book')) ?? [])
      const index = items.findIndex(item => item.name.toLowerCase() === address.name.toLowerCase())
      if (action.type === 'save') {
        if (index >= 0) throw new RangeError('Nama alamat sudah dipakai. Gunakan nama lain.')
        if (items.length >= maxAddresses)
          throw new RangeError('Daftar alamat penuh. Hapus satu alamat untuk menyimpan yang baru.')
        items.unshift(address)
      } else {
        if (index < 0 || !items[index].point.every((n, i) => n === address.point[i]))
          throw new RangeError('Daftar alamat sudah berubah. Buka kembali pencarian.')
        items.splice(index, 1)
      }
      await result(store.put(items, 'book'))
      return items
    }, 'addresses')
  } catch (error) {
    if (error instanceof RangeError) throw error
    throw new Error(storageError)
  }
}
