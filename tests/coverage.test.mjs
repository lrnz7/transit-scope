import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import manifest from '../scripts/dataset-manifest.json' with { type: 'json' }
import { validateSnapshot } from '../scripts/validate-manifest.mjs'
import { buildCoverage } from '../scripts/build-coverage.mjs'
import { buildReceipt } from '../src/lib/compare/receipt/builder.ts'
import { distance } from '@turf/distance'
import { analyze } from '../src/lib/scoring.ts'
import { indexTjStops } from '../src/tj-scoring.js'
import { classifyCoverage, coverageAnchors, inArea, islandMessage, outsideMessage, waterMessage } from '../src/lib/coverage.ts'
import { correctionText, metersText, roadDistanceText } from '../src/lib/distance.ts'
import { gateLabel, nearestGates, saw, validGate } from '../src/lib/saw.ts'
import { buildSummary } from '../src/lib/compare/buildSummary.ts'
import { decodeShareUrl, encodeShareUrl } from '../src/lib/compare/shareUrl.ts'
import { formatWhatsapp } from '../src/lib/compare/formatWhatsapp.ts'
import { renderPng } from '../src/lib/compare/receipt/renderPng.ts'

function read(id) {
  const entry = manifest.find(item => item.id === id)
  assert.equal(entry?.file, id + '.geojson')
  const raw = readFileSync('public/data/' + entry.file)
  assert.equal(createHash('sha256').update(raw).digest('hex'), entry.sha256, entry.file + ' SHA-256')
  const data = JSON.parse(raw)
  validateSnapshot(entry, data)
  return data.features
}

const gates = read('toll-gates')

test('masker sinkron sesuai hasil generator TopoJSON produksi', () => {
  const raw = readFileSync('src/lib/coverageMask.json', 'utf8')
  assert.equal(JSON.stringify(buildCoverage()), raw.trimEnd())
})

test('semua titik produksi berada dalam 5 km dari acuan, termasuk tepi jaringan', () => {
  const anchors = []
  const stops = read('tj-stops').filter(stop => stop.properties.is_boardable)
  const stations = read('stations')
  assert.deepEqual([stations.length, gates.length, stops.length], [126, 280, 2843])
  for (const { geometry: { coordinates: point } } of [...stations, ...gates, ...stops]) {
    assert.equal(classifyCoverage(point), 'covered', point.join(','))
    if (anchors.every(other => distance(point, other) > 5)) anchors.push(point)
    assert(inArea(point), point.join(','))
  }
  assert.equal(coverageAnchors.length, 67)
  assert.deepEqual(coverageAnchors, anchors)
  for (const anchor of coverageAnchors) assert.equal(classifyCoverage(anchor), 'covered')
})

test('koordinat terpencil, laut, sudut persegi, dan luar kota memblokir seluruh perbandingan', async () => {
  const valid = { point: [106.82, -6.2], label: 'Rumah' }
  const outside = [[106.2, -6.95], [106.2, -5.85], [107.35, -6.95], [107.35, -5.85],
    [106.8, -6.95], [107.61, -6.91], [NaN, -6.2], [106.8, Infinity],
    [106.16725, -6.26429], [106.92209, -6.91534], [106.76655, -6.94]]
  const water = [[106.8, -6], [106.83883, -6.07198], [106.85, -6.055], [106.92, -6.1]]
  const island = [[106.734901, -6.0335295], [106.8473546, -5.9846113]]
  const messages = { outside: outsideMessage, water: waterMessage, island: islandMessage }
  for (const [kind, points] of Object.entries({ outside, water, island })) {
    for (const point of points) {
      assert.equal(classifyCoverage(point), kind)
      const pins = [valid, { point, label: 'Jauh' }]
      assert(!inArea(point))
      const error = { name: 'RangeError', message: messages[kind] }
      assert.throws(() => encodeShareUrl('https://example.org', { mode: 'tol', pins }), error)
      assert.throws(() => formatWhatsapp({ pins }, ''), error)
      await assert.rejects(renderPng({ pins }), error)
      if (point.every(Number.isFinite)) {
        let rejected
        assert.equal(decodeShareUrl('?m=tol&p=-6.2,106.82&p=' + point[1] + ',' + point[0],
          message => { rejected = message }), undefined)
        assert.equal(rejected, messages[kind])
      }
    }
  }
})

test('fitur tol rusak ditolak sebelum membuat daftar', () => {
  const point = [106.82, -6.2]
  const bad = [null, {}, { type: 'LineString', coordinates: point },
    ...[null, [0], [0, 1, 2], ['0', 1], [NaN, 0], [Infinity, 0]].map(coordinates =>
      ({ type: 'Point', coordinates }))]
  for (const geometry of bad) {
    const invalid = { ...gates[0], geometry }
    assert.equal(validGate(invalid), false)
    assert.deepEqual(nearestGates(point, [invalid, gates[0]]), nearestGates(point, [gates[0]]))
  }
  assert(gates.every(validGate))
})

test('nama terkurasi, nama jalan, tanpa nama dan akses kembar di Tomang konsisten sampai WhatsApp', () => {
  assert.equal(gateLabel('  Nama resmi ', 'Jalan A'), 'Nama resmi')
  assert.equal(gateLabel('way/123', 'Jalan A'), 'Akses masuk · Jalan A')
  const unknown = gates.filter(gate => gate.properties.name === null)
  assert.equal(unknown.length, 79)
  for (const { properties: p } of unknown) {
    assert.equal(gateLabel(p.name, p.highway_name), p.id === 'toll-access-11100962830'
      ? 'Akses masuk tol tanpa nama' : 'Akses masuk · ' + p.highway_name)
  }
  const point = [106.7960184, -6.1802147]
  const nearest = nearestGates(point, gates)
  assert.deepEqual(nearest.map(g => g.name), [1, 2, 3].map(n => 'Akses ' + n + ' · Simpang Susun Tomang'))
  const row = { index: 0, point, score: nearest[0].score, label: 'Rumah' }
  const snapshot = buildSummary({ mode: 'tol', rows: [row], nearest: [nearest], percent: 50 }, [row])
  const text = formatWhatsapp(snapshot, 'https://example.org')
  assert.match(text, /Akses masuk tol terdekat · Akses 1 · Simpang Susun Tomang/)
  assert.match(text, /garis lurus/)
  assert.doesNotMatch(text, /gerbang|null|osm_hint/i)
})

test('format jarak mengikuti satuan dan tanda desimal Indonesia', () => {
  assert.deepEqual([0, 850, 999, 1000, 1200, 1500, 5420].map(metersText),
    ['0 m', '850 m', '999 m', '1 km', '1,2 km', '1,5 km', '5,4 km'])
})

test('pembulatan tampilan jalan utama tidak menyamarkan ambang dan potongan kecil', () => {
  assert.deepEqual([250, 250.08, 251, 1000, 1001].map(roadDistanceText),
    ['250 m', '>250 m', '251 m', '1 km', '>1 km'])
  assert.equal(correctionText(saw(80, 81, 50, 250)), '0%')
  assert.equal(correctionText(saw(80, 81, 50, 1125)), '12,5%')
  const result = saw(80, 81, 50, 250.08)
  const point = [106.82, -6.224175]
  const row = { point, index: 0, label: 'A', transit: 80, toll: 81, score: result.score, result }
  const summary = buildSummary({ mode: 'gabungan', percent: 50, rows: [row],
    nearest: [nearestGates(point, gates)] }, [row])
  assert.deepEqual(summary.rows.find(r => r.key === 'correction').values, ['<0,01%'])
  assert.match(formatWhatsapp(summary, ''), /jalan utama · <0,01%/)
})

test('batas bersama, pesisir dan tepi jaringan tetap tercakup', () => {
  const samples = {
    JakselJakbar: [106.7905432, -6.2075219], Cileungsi: [107.000234, -6.408389],
    Balaraja: [106.459, -6.191], Cikarang: [107.14508, -6.255299], Karawang: [107.31576, -6.380181],
    Ancol: [106.846456, -6.127855], MuaraAngke: [106.77471, -6.110009], Priok: [106.88145, -6.110601],
    Kosambi: [106.6963453, -6.0677014], Tarumajaya: [106.9901849, -6.1039409],
  }
  for (const [name, point] of Object.entries(samples)) assert.equal(classifyCoverage(point), 'covered', name)
  for (const point of [[], [106.8], [106.8, -6.2, 0], ['106.8', -6.2]]) assert.equal(classifyCoverage(point), 'outside')
})

test('Jonggol, Cariu dan Cibatu Tiga dapat dibandingkan dengan skor nol dari rumus produksi', () => {
  const stations = read('stations')
  const tj = indexTjStops({ type: 'FeatureCollection', features: read('tj-stops') })
  const modes = [...new Set(stations.flatMap(s => s.properties.modes))]
  const pins = [[107.063, -6.467], [107.135, -6.506], [107.154, -6.53]].map((point, index) => ({
    point, label: ['Jonggol', 'Cariu', 'Cibatu Tiga'][index],
  }))
  const reports = pins.map(({ point }) => {
    assert.equal(classifyCoverage(point), 'distant_land')
    assert(inArea(point))
    const report = analyze(point, stations, modes)
    const toll = nearestGates(point, gates)[0].score
    assert.deepEqual([report.score, toll, tj.score(point[1], point[0]).total,
      saw(report.score, toll, 50, 2000).score], [0, 0, 0, 0])
    return report
  })
  const url = new URL(encodeShareUrl('https://example.org', { mode: 'rel', pins }))
  assert.deepEqual(decodeShareUrl(url.search).pins, pins)
  const snapshot = buildSummary({ mode: 'rel', reports }, pins.map((p, index) => ({ ...p, index })))
  assert.match(formatWhatsapp(snapshot, url.href), /Pin A, B, C di luar jangkauan jaringan terpetakan/)
  assert(snapshot.pins.every(pin => pin.walk === 'Di luar jangkauan jaringan'))
  const lines = []
  const ctx = {
    measureText: text => ({ width: text.length * 10 }),
    fillText: (text, x, y) => lines.push({ text, y }),
    fillRect() {},
  }
  const receipt = buildReceipt(ctx, snapshot, gates, new Date())
  for (const draw of receipt.steps) draw(ctx)
  const note = lines.find(line => line.text.includes('Pin A, B, C di luar jangkauan jaringan terpetakan'))
  assert(note && note.y < receipt.height - 26)
})
