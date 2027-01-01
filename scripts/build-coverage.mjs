import { readFileSync, writeFileSync } from 'node:fs'
import { merge } from 'topojson-client'

const topology = JSON.parse(readFileSync(new URL('../public/data/admin-boundaries.topojson', import.meta.url)))
const regions = topology.objects.regions.geometries
const seribu = 5802442

// Encoded polyline, longitude first, retaining the source grid of 10⁻⁷ degrees.
function delta(value) {
  let n = value < 0 ? -2 * value - 1 : 2 * value
  let chars = ''
  while (n >= 32) {
    chars += String.fromCharCode(63 + 32 + n % 32)
    n = Math.floor(n / 32)
  }
  return chars + String.fromCharCode(63 + n)
}

function encode(island) {
  const selected = regions.filter(r => (r.properties.osm_id === seribu) === island)
  return merge(topology, selected).coordinates.map(polygon => {
    if (polygon.length !== 1) throw new Error('Review coverage holes before generating rings')
    let x = 0, y = 0, line = ''
    for (const [lon, lat] of polygon[0]) {
      const a = Math.round(lon * 1e7), b = Math.round(lat * 1e7)
      line += delta(a - x) + delta(b - y)
      x = a
      y = b
    }
    return line
  })
}

export function buildCoverage() {
  const mask = { bbox: topology.bbox, mainland: encode(false), islands: encode(true) }
  if (regions.length !== 22 || mask.mainland.length !== 6 || mask.islands.length !== 9)
    throw new Error('Review the coastal gaps and islands in docs/admin-boundaries.md')
  return mask
}

if (import.meta.main) {
  writeFileSync(new URL('../src/lib/coverageMask.json', import.meta.url), JSON.stringify(buildCoverage()) + '\n')
}
