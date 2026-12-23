import { lineTitle, type Proposal } from './planned.ts'

type Properties = Proposal['properties']
export const stopNames = (p: Properties) => p.stops.map((s) => s.nama).join(' – ')
export const tierLabel = (p: Properties) => (p.tier ? 'Tier ' + p.tier : 'Data parsial')

export function proposalPopup(items: Proposal[]) {
  const div = document.createElement('div')
  div.className = 'jutpi-popup'
  function append(parent: HTMLElement, tag: string, text: string) {
    const row = document.createElement(tag)
    row.textContent = text
    parent.append(row)
  }
  for (const { properties: p } of items) {
    append(div, 'strong', lineTitle(p.line))
    append(div, 'div', stopNames(p))
    append(div, 'div', tierLabel(p) + (p.verified ? ' · Terverifikasi' : ' · Belum diverifikasi'))
    if (p.needsCheck || p.defaultOff) append(div, 'b', 'Perlu diperiksa')
    append(
      div,
      'div',
      p.verified
        ? 'Tidak memengaruhi skor akses.'
        : 'Lokasi masih berupa perkiraan. Tidak memengaruhi skor akses.',
    )
    const details = document.createElement('details')
    append(details, 'summary', 'Detail sumber dan kode stasiun')
    append(details, 'div', p.stops.map((s) => s.id + ' (PDF ' + s.kode_pdf + ')').join(' → '))
    append(details, 'div', 'source_type: ' + p.source_type)
    append(details, 'div', 'Sumber: ' + p.source)
    for (const note of [...p.flags, ...p.notes]) append(details, 'div', note)
    div.append(details)
  }
  return div
}

export function whiteContrast(hex: string) {
  const channels = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  const [r, g, b] = channels
  return 1.05 / (0.05 + 0.2126 * r + 0.7152 * g + 0.0722 * b)
}

// A reversed path needs the opposite normal to stay in the same screen reference frame.
export function routeGroups(items: Proposal[]) {
  const groups = new Map<string, { key: string; direction: number }[]>()
  for (const { geometry, properties } of items) {
    if (geometry.type !== 'LineString') continue
    const forward = JSON.stringify(geometry.coordinates)
    const reverse = JSON.stringify([...geometry.coordinates].reverse())
    const signature = forward < reverse ? forward : reverse
    const group = groups.get(signature) ?? []
    group.push({ key: properties.key, direction: signature === forward ? 1 : -1 })
    groups.set(signature, group)
  }
  return [...groups.values()].filter(group => group.length > 1)
}

export function routeOffsets(items: Proposal[], groups = routeGroups(items)) {
  const visible = new Set(items.map(item => item.properties.key))
  const offsets = new Map<string, number>()
  for (const candidates of groups) {
    const group = candidates.filter(item => visible.has(item.key))
    if (group.length < 2) continue
    group.sort((a, b) => a.key.localeCompare(b.key))
    group.forEach(({ key, direction }, i) =>
      offsets.set(key, direction * 8 * (i - (group.length - 1) / 2)),
    )
  }
  return offsets
}
