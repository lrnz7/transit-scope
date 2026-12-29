import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { parseAdminBoundaries } from '../src/lib/adminBoundaries.ts'
import names from './admin-name-overrides.json' with { type: 'json' }
import { readdirSync, readFileSync } from 'node:fs'

const directory = new URL('../public/data/', import.meta.url)
const text = value => typeof value === 'string' && value.trim().length > 0

export function validateInventory(entries, files) {
  const ids = new Set(entries.map(entry => entry.id))
  assert.equal(ids.size, entries.length, 'ID dataset duplikat')
  const remaining = new Set(files.filter(file => /\.(geo|topo)json$/.test(file)))
  for (const entry of entries) {
    const { id, file, geometry, expectedFeatures, source, snapshot, dependsOn } = entry
    const admin = id === 'admin-boundaries'
    assert(text(id) && file === id + (admin ? '.topojson' : '.geojson'), 'ID atau nama berkas tidak valid: ' + id)
    assert(remaining.delete(file), file + ' hilang dari public/data/')
    assert.equal(entry.required, true, file + ' wajib dalam snapshot produksi')
    assert(Array.isArray(geometry) && geometry.length && geometry.every(text), file + ' geometry')
    assert(Number.isSafeInteger(expectedFeatures) && expectedFeatures > 0, file + ' expectedFeatures')
    assert(source === null || text(source), file + ' source')
    assert(snapshot === null || text(snapshot), file + ' snapshot')
    if (admin) {
      assert.match(entry.sourceSha256, /^[a-f0-9]{64}$/)
      assert.match(entry.source, /OpenStreetMap.*ODbL/)
      assert.equal(entry.osm_source_date, snapshot)
      assert.equal(entry.note, 'indikatif untuk orientasi peta, bukan rujukan hukum')
      assert.equal(expectedFeatures, 22)
    }
    if (id === 'arterial-roads') {
      assert.equal(entry.bboxOrder, 'south,west,north,east')
      assert(Array.isArray(entry.bbox) && entry.bbox.length === 4 && entry.bbox.every(Number.isFinite), file + ' bbox')
      const [south, west, north, east] = entry.bbox
      assert(south < north && west < east, file + ' bbox terbalik')
      assert.match(entry.sourceSha256, /^[a-f0-9]{64}$/, file + ' sourceSha256')
      assert(Number.isSafeInteger(entry.sourceWays) && entry.sourceWays > 0, file + ' sourceWays')
    }
    assert.match(entry.sha256, /^[a-f0-9]{64}$/, file + ' sha256')
    assert(Array.isArray(dependsOn) && dependsOn.every(key => key !== id && ids.has(key)), file + ' dependsOn')
    assert(Array.isArray(entry.knownWarnings), file + ' knownWarnings')
  }
  assert(!remaining.size, 'GeoJSON di luar manifest: ' + [...remaining].join(', '))
}

export function validateWarnings(actual, known, label) {
  assert(Array.isArray(actual), label + ' perlu daftar peringatan')
  const pending = new Map(known.map(w => [w.key, w]))
  assert.equal(pending.size, known.length, label + ' knownWarnings duplikat')
  for (const warning of actual) {
    const expected = pending.get(warning.key)
    assert(expected, label + ' peringatan baru: ' + JSON.stringify(warning))
    assert.deepEqual(warning, expected, label + ' peringatan berubah: ' + warning.key)
    pending.delete(warning.key)
  }
  assert(!pending.size, label + ' peringatan hilang: ' + [...pending.keys()].join(', '))
}

export function validateSnapshot(entry, data) {
  const { file, geometry, expectedFeatures, knownWarnings } = entry
  if (entry.id === 'admin-boundaries') {
    assert.equal(data?.type, 'Topology')
    assert.equal(data.snapshot, entry.snapshot)
    const regions = data.objects.regions.geometries
    assert.equal(regions.length, expectedFeatures)
    for (const { type, properties: p } of regions) {
      assert(geometry.includes(type), file + ' geometri wilayah')
      const expected = names[p.osm_id]
      assert(expected?.province_id && expected.province_id === p.province_id)
      assert.equal(p.type, expected.type)
      assert.equal(p.label, expected.label)
      assert.equal(p.province, names[p.province_id].label)
    }
    parseAdminBoundaries(data)
    return
  }
  assert(data?.type === 'FeatureCollection' && Array.isArray(data.features), file + ' perlu FeatureCollection')
  assert.equal(data.features.length, expectedFeatures,
    `${file}: ${data.features.length} fitur, seharusnya ${expectedFeatures}`)
  for (const [i, feature] of data.features.entries()) {
    assert(feature?.type === 'Feature' && geometry.includes(feature.geometry?.type),
      `${file} fitur ${i}: perlu ${geometry.join(' atau ')}`)
  }
  if ('snapshot' in data) assert.equal(data.snapshot, entry.snapshot, file + ' snapshot berubah')
  if (knownWarnings.length || 'warnings' in data) {
    validateWarnings('warnings' in data ? data.warnings : [], knownWarnings, file)
  }
}

export function loadDatasets(manifest) {
  validateInventory(manifest, readdirSync(directory))
  const datasets = new Map()
  const changed = []
  for (const entry of manifest) {
    const raw = readFileSync(new URL(entry.file, directory))
    let data
    try {
      data = JSON.parse(raw)
    } catch (error) {
      throw new Error(entry.file + ': JSON tidak valid', { cause: error })
    }
    validateSnapshot(entry, data)
    datasets.set(entry.id, data)
    if (createHash('sha256').update(raw).digest('hex') !== entry.sha256) changed.push(entry.file)
  }
  assert(!changed.length, 'SHA-256 berbeda dari manifest: ' + changed.join(', '))
  return datasets
}
