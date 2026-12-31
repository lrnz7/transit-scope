import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { cleanLabel, decodeShareUrl, encodeShareUrl } from '../src/lib/compare/shareUrl.ts'
import { buildSummary, partnerFacts } from '../src/lib/compare/buildSummary.ts'
import { formatWhatsapp } from '../src/lib/compare/formatWhatsapp.ts'
import { analyze } from '../src/lib/scoring.ts'
import { indexTjStops } from '../src/tj-scoring.js'

const data = name => JSON.parse(readFileSync(new URL('../public/data/' + name + '.geojson', import.meta.url)))
const stations = data('stations').features
const index = indexTjStops(data('tj-stops'))
const modes = ['KRL', 'MRT', 'LRT Jakarta', 'LRT Jabodebek']
const pins = [[106.823351, -6.204347], [106.94168, -6.257093], [106.82, -6.4], [106.9, -6.32]]
  .map((point, index) => ({ point, index, label: index === 0 ? 'Kost A' : '' }))
const base = 'https://example.org/?old=1#test'

test('WhatsApp mengikuti pin yang dipilih dan melewati wilayah yang belum termuat', () => {
  const reports = pins.map(p => analyze(p.point, stations, modes))
  const selected = [{ ...pins[2], region: 'Kota Depok · Jawa Barat' }, pins[0]]
  const snap = buildSummary({ mode: 'rel', reports }, selected)
  const text = formatWhatsapp(snap, base)
  assert(text.includes('-6.40000, 106.82000\nKota Depok · Jawa Barat\n'))
  assert(text.includes('-6.20435, 106.82335\n'))
  assert.doesNotMatch(text, /null|undefined|Memuat wilayah|Di luar cakupan wilayah/)
  assert.equal(text.split('Kota Depok · Jawa Barat').length, 2)
})

test('Tautan memuat mode, filter aktif dan label singkat tanpa skor atau kueri lama', () => {
  const view = { mode: 'rel', filters: ['KRL'], pins: [
    { point: pins[0].point, label: 'Rumah, Ibu & Ayah + #1' }, { point: pins[1].point, label: '' },
  ] }
  const url = new URL(encodeShareUrl(base, view))
  assert.deepEqual([...url.searchParams.keys()], ['m','f','p','p'])
  assert.equal(url.hash, '')
  assert.deepEqual(decodeShareUrl(url.search), view)
  assert.equal(cleanLabel('  A\n\t  B\u0000\u202e C '), 'A B C')
  assert.equal(cleanLabel('x'.repeat(23) + '𠮷!'), 'x'.repeat(23) + '𠮷')
  assert.throws(() => encodeShareUrl(base, { mode: 'tj', pins: [{ point: [0, 0], label: '' }] }))
})

test('Tautan cacat diabaikan, pin sah maksimal lima, teks dipotong sebelum dipakai', () => {
  assert.equal(decodeShareUrl('?m=tj&w=direct'), undefined)
  for (const value of ['1,1', '-6.2,Infinity', '-6,', '106,-6', '-6.2,107.351', 'NaN,106.8',
    '-6.2,106.8,%FF', '-6.2,106.8,%zz', '-6.2,0x6b', '-6.2,1.07e2']) {
    assert.equal(decodeShareUrl('?m=tj&p=' + value), undefined)
  }
  const p = '&p=-6.2,106.8,' + 'z'.repeat(30)
  for (const m of ['', 'rel&m=tj', 'bus']) assert.equal(decodeShareUrl('?m=' + m + p), undefined)
  const valid = decodeShareUrl('?m=tj&p=bad' + p.repeat(6))
  assert.equal(valid.mode, 'tj')
  assert.equal(valid.pins.length, 4)
  assert.equal(valid.pins[0].label.length, 24)
  assert.equal(decodeShareUrl('?m=tj' + p.repeat(6)).pins.length, 5)
})

test('Ringkasan rel mengikuti filter, membatasi kolom dan memisahkan fakta TJ', () => {
  const reports = pins.map(p => analyze(p.point, stations, modes))
  const source = { mode: 'rel', reports }
  const other = partnerFacts(pins.map(p => p.point), index)
  const snapshot = buildSummary(source, pins.map((p, i) => ({ ...p, other: other[i] })))
  assert.equal(snapshot.pins.length, 3)
  assert.equal(snapshot.pins[0].score, reports[0].score)
  assert.equal(snapshot.pins[0].other.name, 'Galunggung')
  assert.equal(snapshot.pins[1].walk, 'Zona jalan kaki masih dimuat.')
  assert.deepEqual(snapshot.winners.distance, [0])
  assert.match(snapshot.verdict, /A paling dekat/)
  const tied = buildSummary(source, [pins[0], pins[0]])
  assert.deepEqual(tied.winners.score, [0, 1])
  assert.match(tied.verdict, /sama dekat/)
  assert.ok(!tied.rows.some(r => r.key === 'other'))
  assert.throws(() => buildSummary(source, []))
})

test('Ringkasan TJ memeriksa klaster terdekat, membedakan zona, luar zona dan data kosong', () => {
  const results = pins.map(({ point: [x, y] }) => index.score(y, x))
  const source = { mode: 'tj', index, results }
  const other = partnerFacts([pins[0].point], stations)[0]
  for (const radius of [800, 1000, 1200, null, undefined]) {
    const zones = { lookup(id) {
      assert.equal(id, 'H00283P')
      return radius ? { properties: { ringMeters: radius } } : radius
    } }
    const snap = buildSummary({ ...source, zones }, [{ ...pins[0], other }])
    const pin = snap.pins[0]
    assert.equal(pin.score, results[0].total)
    assert.equal(pin.walk, radius ? 'Masuk zona jalan kaki ≤' + ({ 800: '800 m', 1000: '1 km', 1200: '1,2 km' })[radius]
      : radius === null ? 'Di luar zona jalan kaki' : 'Garis lurus saja')
    const text = formatWhatsapp(snap, base)
    for (const s of ['Kereta terdekat', 'garis lurus', 'Mikrotrans', 'BisKita', 'kebisingan', 'banjir', pin.walk])
      assert.ok(text.includes(s))
    assert.ok(text.endsWith(base))
    assert.doesNotMatch(text, /Bobot|gabungan/)
  }
  const snap = buildSummary(source, [pins[1]])
  assert.equal(snap.pins[0].label, 'Jatibening 2')
  assert.doesNotMatch(formatWhatsapp(snap, base), /Kereta terdekat|OSM/)
})

test('Mode Rel memakai jarak lurus filtrasi meski pin masuk zona jalan kaki', () => {
  const report = analyze(pins[0].point, stations, ['MRT'])
  const { station, meters } = report.nearest[0]
  const zones = {
    lookup(id) { assert.equal(id, station.properties.id); return 800 },
    rings: () => [{ properties: { ringMeters: 800 } }],
  }
  const snapshot = buildSummary({ mode: 'rel', filters: ['MRT'], reports: [report], zones }, [pins[0]])
  assert.equal(snapshot.title, 'MRT')
  assert.equal(snapshot.pins[0].score, report.score)
  assert.equal(snapshot.pins[0].nearest.meters, meters)
  assert.equal(snapshot.pins[0].walk, 'Masuk zona jalan kaki ≤800 m')
  assert.match(snapshot.verdict, /garis lurus/)
})

test('Nama bawaan tetap utuh, hanya nama manual dibatasi', () => {
  const report = analyze(pins[0].point, stations, modes)
  const name = 'Tebet Eco Park Arah Timur'
  const copy = structuredClone(report)
  copy.nearest[0].station.properties.name = name
  const source = { mode: 'rel', reports: [copy] }
  const label = value => buildSummary(source, [{ ...pins[0], label: value }]).pins[0].label
  assert.equal(label(''), name)
  assert.equal(label(name), name.slice(0, 24))
})

test('Rangkasbitung mempertahankan skor dan koordinat setelah tautan dibuka', () => {
  const roundTrip = point => {
    const url = encodeShareUrl(base, { mode: 'rel', pins: [{ point, label: '' }] })
    const restored = decodeShareUrl(new URL(url).search).pins[0].point
    assert.deepEqual(restored, point)
    const before = analyze(point, stations, modes)
    const after = analyze(restored, stations, modes)
    assert.equal(after.score, before.score)
    assert.equal(after.nearest[0].meters, before.nearest[0].meters)
    return after.score
  }
  assert.equal(roundTrip([106.251523, -6.339301518]), 19)
  assert.equal(roundTrip([106.251523, -6.339302]), 45)
  for (const radius of [400, 800, 1200, 1500]) {
    for (const delta of [-0.01, 0, 0.01, 0.49, 0.51]) {
      roundTrip([106.251523, -6.352796 + (radius + delta) * 180 / (Math.PI * 6371008.8)])
    }
  }
})

test('F01: skor TJ Damai bertahan saat tautan dibuka dengan metode yang sama', async () => {
  const { productionClusters, indexTjZones } = await import('../src/lib/tjIsochrones.ts')
  const dataset = data('tj-isochrones')
  const zones = indexTjZones(dataset, productionClusters(index), dataset.stops_sha256)
  const score = view => {
    const [lon, lat] = view.pins[0].point
    return index.score(lat, lon, { bonusZone: view.w === 'network' ? zones.bonusZone : undefined }).total
  }
  for (const [w, expected] of [['network', 28], ['direct', 63]]) {
    const view = { mode: 'tj', w, pins: [{ point: [106.78, -6.16], label: '' }] }
    const decoded = decodeShareUrl(new URL(encodeShareUrl(base, view)).search)
    assert.deepEqual(decoded, view)
    assert.equal(score(view), expected)
    assert.equal(score(decoded), score(view))
  }
  for (const extra of ['', '&w=NETWORK', '&w=network&w=direct', '&w=other']) {
    const legacy = decodeShareUrl('?m=tj&p=-6.16,106.78' + extra)
    assert.equal(legacy.w, undefined)
    assert.equal(score(legacy), 63)
  }
  assert.equal(decodeShareUrl('?m=rel&w=network&p=-6.16,106.78').w, undefined)
})

test('Label dengan markup tetap berupa teks dalam satu parameter pin', () => {
  const label = '<b>Rumah</b>&w=network'
  const url = new URL(encodeShareUrl(base, { mode: 'tj', pins: [{ point: [106.78, -6.16], label }] }))
  assert.deepEqual([...url.searchParams.keys()], ['m', 'p'])
  assert.equal(decodeShareUrl(url.search).pins[0].label, label)
})
