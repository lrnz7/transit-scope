import { mapBounds, type Address } from './geocoding.ts'

export const addressKey = 'jangkau.addresses.v1'
export const addressNameLimit = 80
const maxAddresses = 50
const storageError = 'Penyimpanan alamat tidak tersedia. Periksa izin dan ruang penyimpanan browser.'
const invalidData = 'Ada data alamat yang tidak dapat dibaca. Hanya alamat yang valid yang muncul.'

function checkedAddress(value: unknown): Address | undefined {
  if (!value || typeof value !== 'object') return
  const { name, point } = value as Partial<Address>
  const [[south, west], [north, east]] = mapBounds
  if (typeof name !== 'string' || !name.trim() || name.length > addressNameLimit ||
      /[\p{Cc}\p{Cf}\p{Cs}]/u.test(name) ||
      !Array.isArray(point) || point.length !== 2) return
  const [lon, lat] = point
  if (!Number.isFinite(lon) || !Number.isFinite(lat) ||
      lon < west || lon > east || lat < south || lat > north) return
  return { name: name.trim().normalize('NFC'), point: [lon, lat] }
}

export function readAddresses(): { items: Address[]; warning?: string; readOnly?: boolean } {
  let raw: string | null
  try {
    raw = localStorage.getItem(addressKey)
  } catch {
    return { items: [], warning: storageError, readOnly: true }
  }
  if (raw === null) return { items: [] }
  try {
    const data = JSON.parse(raw)
    if (Number.isInteger(data?.version) && data.version > 1)
      return { items: [], warning: 'Perbarui Jangkau untuk membuka versi data alamat ini.', readOnly: true }
    if (data?.version !== 1 || !Array.isArray(data.addresses)) return { items: [], warning: invalidData }
    const names = new Set<string>()
    const items: Address[] = []
    for (const row of data.addresses) {
      const item = checkedAddress(row)
      if (!item || names.has(item.name.toLowerCase())) continue
      names.add(item.name.toLowerCase())
      items.push(item)
      if (items.length === maxAddresses) break
    }
    return items.length === data.addresses.length ? { items } : { items, warning: invalidData }
  } catch {
    return { items: [], warning: invalidData }
  }
}

export type AddressAction = { type: 'save' | 'delete'; address: Address }

export function updateAddresses(action: AddressAction) {
  const address = checkedAddress(action.address)
  if (!address) throw new RangeError('Periksa nama dan koordinat alamat.')
  const { items, warning, readOnly } = readAddresses()
  if (readOnly) throw new Error(warning)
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
  try {
    localStorage.setItem(addressKey, JSON.stringify({ version: 1, addresses: items }))
  } catch {
    throw new Error(storageError)
  }
  return items
}
