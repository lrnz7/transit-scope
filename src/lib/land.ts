import mask from './coverageMask.json' with { type: 'json' }

// Index edges in 0.01° latitude bands so map hover only scans a local slice.
type Edge = [number, number, number, number]
const band = (y: number) => Math.floor(y / 100_000)

function index(lines: string[]) {
  const bands = new Map<number, Edge[]>()
  for (const line of lines) {
    let i = 0
    function delta() {
      let value = 0, factor = 1, digit
      do {
        digit = line.charCodeAt(i++) - 63
        value += (digit & 31) * factor
        factor *= 32
      } while (digit >= 32)
      return value % 2 ? -(value + 1) / 2 : value / 2
    }
    let x = delta(), y = delta()
    while (i < line.length) {
      const a = x, b = y
      x += delta()
      y += delta()
      const edge: Edge = [a, b, x, y]
      for (let j = band(Math.min(b, y)); j <= band(Math.max(b, y)); j++) {
        const edges = bands.get(j) ?? []
        edges.push(edge)
        bands.set(j, edges)
      }
    }
  }
  return (x: number, y: number) => {
    let inside = false
    for (const [a, b, c, d] of bands.get(band(y)) ?? []) {
      if (y < Math.min(b, d) || y > Math.max(b, d)) continue
      if ((x - a) * (d - b) === (y - b) * (c - a) &&
          x >= Math.min(a, c) && x <= Math.max(a, c)) return true
      if ((b > y) !== (d > y) && x < a + (y - b) * (c - a) / (d - b)) inside = !inside
    }
    return inside
  }
}

const mainland = index(mask.mainland)
const islands = index(mask.islands)
const [west, south, east, north] = mask.bbox.map(v => Math.round(v * 1e7))

export function landAt(lon: number, lat: number) {
  const x = Math.round(lon * 1e7), y = Math.round(lat * 1e7)
  if (x < west || x > east || y < south || y > north) return 'outside'
  if (islands(x, y)) return 'island'
  if (mainland(x, y)) return 'mainland'
  // Only the audited northern openings reach this band (southernmost vertex −6.1276755).
  return y >= -61_300_000 ? 'water' : 'outside'
}
