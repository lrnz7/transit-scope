import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parseSnapped } from '../scripts/jutpi3.mjs'

const catalog = JSON.parse(readFileSync(new URL('../docs/jutpi3/catalog.json', import.meta.url)))
const rows = catalog.lines.flatMap(l => l.stations)
const parse = (...features) => parseSnapped(catalog, {type:'FeatureCollection',features}).features
const point = (id,coordinates=[106.8,-6.2]) => ({
  type:'Feature',properties:{id,source:'test',verified:true},geometry:{type:'Point',coordinates}
})
const edge = (from,to) => ({
  type:'Feature',properties:{from,to,source:'test',verified:true},
  geometry:{type:'LineString',coordinates:[[106.8,-6.2],[106.81,-6.21]]}
})

test('Tier terpisah dan C15 dihitung sekali', () => {
  assert.equal(new Set(rows.map(s => s.id)).size,rows.length)
  assert.equal(rows.filter(s => s.kode_pdf === 'C15').length,1)
  for (const [tier,n,flags] of [[1,62,10],[2,137,3],[3,186,10]]) {
    const selected = rows.filter(s => s.tier === tier)
    assert.equal(selected.length,n)
    assert.equal(selected.filter(s => s.flags.length).length,flags)
  }
  assert.equal(rows.find(s => s.id === 'S-30').tier,1)
  assert.equal(rows.find(s => s.id === 'S-31').tier,2)
})
test('Cabang, lingkar dan titik diskrit', () => {
  assert.equal(parse(edge('S-06','S-43'),edge('S-42','S-01'),edge('BG-25','BG-01'),point('BT-04')).length,4)
  assert.throws(() => parse(edge('S-42','S-43')))
  assert.throws(() => parse(edge('BT-01','BT-02')))
})
test('Validasi koordinat, status dan identitas', () => {
  for (const id of ['B-06','S-01','PG-01','S10']) assert.throws(() => parse(point(id)))
  assert.throws(() => parse(point('S-13',[-6,106])))
  assert.throws(() => parse(point('S-13',[500,200])))
  assert.throws(() => parse(point('S-31'),point('S-31')))
  const unverified = point('S-31')
  unverified.properties.verified = false
  assert.throws(() => parse(unverified))
  assert.equal(parse(point('S-31'),point('S-45')).length,2)
  for (const id of ['L-44','S-09','LT-16','S-13']) assert(parse(point(id))[0].properties.reviewOnly)
})
