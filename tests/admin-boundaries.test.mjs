import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { matchesGlob } from 'node:path'
import test from 'node:test'
import { feature } from 'topojson-client'
import { classifyCoverage, inArea } from '../src/lib/coverage.ts'
import { parseAdminBoundaries } from '../src/lib/adminBoundaries.ts'
import { boundaryStyle } from '../src/lib/adminStyles.ts'
import { adminBoundaryRule, precacheExclusions } from '../vite.config.ts'
import manifest from '../scripts/dataset-manifest.json' with { type: 'json' }
import { validateSnapshot } from '../scripts/validate-manifest.mjs'

const entry = manifest.find(e => e.id === 'admin-boundaries')
const raw = readFileSync(new URL('../public/data/' + entry.file, import.meta.url), 'utf8')
const data = JSON.parse(raw)
const admin = parseAdminBoundaries(data)
const { lookupAdminBoundary } = admin

test('22 hasil pencarian mengacu ke geometri yang sama dengan lookup Pin', () => {
  assert.equal(admin.districts.length, 22)
  const regions = feature(data, data.objects.regions).features
  for (const region of admin.districts) {
    const expected = regions.find(f => f.properties.osm_id === region.osm_id)
    assert.deepEqual(region, expected.properties)
    assert.deepEqual(admin.geometryFor(region.osm_id), expected.geometry)
  }
  const point = [106.8272, -6.1754]
  const district = lookupAdminBoundary(point[1], point[0])
  assert(admin.districts.includes(district))
  assert.equal(admin.geometryFor(district.osm_id), admin.tintedAreas([point]).get(district.osm_id))
  assert.equal(admin.geometryFor(-1), undefined)
})

test('Teks wilayah memakai label dan provinsi, tanpa menebak titik di laut', () => {
  for (const [point, label] of [
    [[106.69, -6.29], 'Kota Tangerang Selatan · Banten'],
    [[106.8272, -6.1754], 'Jakarta Pusat · DKI Jakarta'],
    [[106.734901, -6.0335295], 'Kepulauan Seribu · DKI Jakarta'],
    [[106.8, -6.48], 'Kab. Bogor · Jawa Barat'],
    [[106.8, -6.595], 'Kota Bogor · Jawa Barat'],
    [[106.85, -6.055], 'Di luar cakupan wilayah'],
  ]) assert.equal(admin.regionText(point), label)
})

test('Tint A dan B unik per wilayah, tetap menyimpan pulau dan lubang', () => {
  const a = [106.8272, -6.1754]
  const b = [106.823, -6.183]
  const c = [106.8, -6.23]
  assert.deepEqual([...admin.tintedAreas([a, b, c]).keys()], [7625977])
  assert.deepEqual([...admin.tintedAreas([a, c]).keys()], [7625977, 5802438])
  assert.equal(admin.tintedAreas([null, [106.85, -6.055]]).size, 0)
  const islands = admin.tintedAreas([null, [106.734901, -6.0335295]]).get(5802442)
  assert.equal(islands.type, 'MultiPolygon')
  assert.equal(islands.coordinates.length, 9)
  const bogor = admin.tintedAreas([[106.8, -6.48], [106.8, -6.595]])
  assert.equal(bogor.get(14762112).coordinates.length, 2)
  assert.equal(bogor.get(14745927).coordinates.length, 1)
})

test('Kedua kelas terlihat pada semua zoom dan meredup mulai zoom 14', () => {
  for (const [zoom, province, local] of [
    [9, 0.65, 0.3], [10, 0.65, 0.3], [11, 0.68, 0.66], [13, 0.68, 0.66],
    [14, 0.46, 0.54], [15, 0.46, 0.54],
  ]) {
    assert.equal(boundaryStyle('province', zoom).opacity, province)
    assert.equal(boundaryStyle('regency_city', zoom).opacity, local)
    assert(boundaryStyle('province', zoom).weight > boundaryStyle('regency_city', zoom).weight)
  }
})

test('Kota Bogor, lubang kabupaten, pulau, laut dan luar cakupan', () => {
  assert.equal(lookupAdminBoundary(-6.595, 106.8).label, 'Kota Bogor')
  assert.equal(lookupAdminBoundary(-6.48, 106.8).label, 'Kab. Bogor')
  for (const [lat, lon] of [[-6.0335295, 106.734901], [-6.0316676, 106.8501755], [-5.9786831, 106.7078248]]) {
    assert.equal(lookupAdminBoundary(lat, lon).osm_id, 5802442)
  }
  for (const [lat, lon] of [[-6.072, 106.839], [-6.91, 106.931], [-6.264, 106.167], [0, 0],
    [106.8272, -6.1754], [NaN, 106.82], [-6.2, Infinity]]) {
    assert.equal(lookupAdminBoundary(lat, lon), null)
  }
})

test('Kedua sisi lima batas provinsi, sekitar 25 meter dari garis sumber', () => {
  for (const [lat, lon, id] of [
    [-6.369795, 106.887985, 5802441], [-6.3699581, 106.8884065, 14525364],
    [-6.355722, 106.8312697, 5802438], [-6.3561649, 106.83136, 14525364],
    [-6.3608429, 106.7544539, 7641582], [-6.3612949, 106.7544407, 14525364],
    [-6.2381343, 106.9431128, 14509733], [-6.2381967, 106.9426653, 5802441],
    [-6.1794009, 106.7052619, 7641583], [-6.178976, 106.705416, 7626001],
  ]) assert.equal(lookupAdminBoundary(lat, lon)?.osm_id, id)
})

function segments(lines, visit) {
  for (const line of lines) {
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i]
      assert.notDeepEqual(a, b)
      visit([a.join(','), b.join(',')].sort().join('|'), a, b)
    }
  }
}

test('Tiap segmen bersama muncul tepat sekali sesuai kelas, tanpa garis luar dan tepi klip', () => {
  const owners = new Map()
  const regions = feature(data, data.objects.regions).features
  for (const { geometry, properties } of regions) {
    const rings = geometry.type === 'Polygon' ? geometry.coordinates : geometry.coordinates.flat()
    segments(rings, key => {
      if (!owners.has(key)) owners.set(key, [])
      owners.get(key).push(properties)
    })
  }
  const expected = new Map()
  for (const [key, pair] of owners) {
    if (pair.length === 1) continue
    assert.equal(pair.length, 2)
    const [a, b] = pair
    assert.notEqual(a.osm_id, b.osm_id)
    expected.set(key, a.province_id === b.province_id ? 'regency_city' : 'province')
  }
  assert.equal(expected.size, 22093)
  for (const type of ['province', 'regency_city']) {
    segments(admin[type].coordinates, (key, a, b) => {
      assert.equal(expected.get(key), type, key)
      expected.delete(key)
      data.bbox.forEach((edge, i) => {
        assert(!(Math.abs(a[i % 2] - edge) < 1e-9 && Math.abs(b[i % 2] - edge) < 1e-9))
      })
    })
  }
  assert.equal(expected.size, 0)
})

test('Snapshot menolak wilayah ganda, provinsi salah dan ring terbuka', () => {
  assert(raw.endsWith('\n') && !raw.includes('\r'))
  validateSnapshot(entry, data)
  for (const mutate of [
    d => d.objects.regions.geometries.pop(),
    d => { d.objects.regions.geometries[1] = d.objects.regions.geometries[0] },
    d => { d.objects.regions.geometries[0].properties.province_id = 1 },
    d => { d.arcs[0][0][0] += 100 },
  ]) {
    const copy = structuredClone(data)
    mutate(copy)
    assert.throws(() => validateSnapshot(entry, copy))
  }
})

test('TopoJSON hanya masuk cache runtime NetworkFirst', () => {
  const path = 'data/' + entry.file
  assert(precacheExclusions.some(glob => matchesGlob(path, glob)))
  assert(precacheExclusions.some(glob => matchesGlob('assets/AdminLayer-abcdef.js', glob)))
  assert(precacheExclusions.some(glob => matchesGlob('assets/adminBoundaries-abcdef.js', glob)))
  assert(adminBoundaryRule.urlPattern.test('/' + path))
  assert.equal(adminBoundaryRule.handler, 'NetworkFirst')
})

test('seluruh vertex dan titik interior sembilan bagian Kepulauan Seribu selalu ditolak sebagai pulau', () => {
  const interiors = [[106.6938598, -5.9777634], [106.7078248, -5.9786831], [106.734901, -6.0335295],
    [106.7357841, -6.038828], [106.7468461, -6.0358085], [106.7814859, -6.0042096],
    [106.8319381, -6.0062919], [106.8473546, -5.9846113], [106.8501755, -6.0316676]]
  const parts = admin.geometryFor(5802442).coordinates
  assert.equal(parts.length, interiors.length)
  for (const point of interiors) assert.equal(lookupAdminBoundary(point[1], point[0])?.osm_id, 5802442)
  for (const point of [...parts.flat(2), ...interiors]) {
    assert.equal(classifyCoverage(point), 'island', point.join(','))
    assert.equal(inArea(point), false)
  }
  const border = [106.7905432, -6.2075219]
  assert.equal(lookupAdminBoundary(border[1], border[0]), null)
  assert.equal(classifyCoverage(border), 'covered')
})
