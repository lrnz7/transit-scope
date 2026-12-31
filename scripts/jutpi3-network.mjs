import assert from 'node:assert/strict'
import {distance} from '@turf/distance'
import {readFileSync, writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {parseSnapped, isPlanConnector} from './jutpi3.mjs'

const root = new URL('../', import.meta.url)
const read = path => JSON.parse(readFileSync(new URL(path, root), 'utf8'))
const catalog = read('docs/jutpi3/catalog.json')
const rows = new Map(catalog.lines.flatMap(line => line.stations.map(s => [s.id,s])))
const refs = read('docs/jutpi3/coordinates.json')
const dataset = name => new Map(read('public/data/'+name+'.geojson').features.map(
  f => [f.properties.id, f.geometry.coordinates]
))
const stations = dataset('stations')
const stationRefsV830 = new Map([
  ['S-09', {id:'pasar-pramuka', coordinates:[106.86386,-6.19385]}],
  ['S-10', {id:'matraman-lrt', coordinates:[106.859983,-6.195062]}],
])

function stationCoordinates(key, id) {
  const historical = stationRefsV830.get(key)
  if (!historical) return stations.get(id)
  assert.equal(id,historical.id,key)
  return historical.coordinates
}

const plans = dataset('planned-stations')
const tracks = dataset('lines')
const estimate = 'Perkiraan area kelurahan/koridor (indikatif)'

function qgisIndex(file, type) {
  const result = new Map()
  for (const feature of read('docs/jutpi3/'+file+'-qgis-fixed.geojson').features) {
    const {id,from,to,key} = feature.properties
    assert.equal(feature.geometry.type,type)
    assert.equal(key,type === 'Point' ? id : from+'>'+to)
    assert(!result.has(key), 'Duplikat '+key)
    result.set(key,feature)
  }
  return result
}

const points = qgisIndex('points','Point')
const lines = qgisIndex('lines','LineString')
const overrides = new Map()
for (const [key,{geometry}] of lines) {
  const coords = geometry.coordinates
  assert(coords.length >= 2,key)
  if (coords.length > 2) overrides.set(key,coords.slice(1,-1))
}

export function location(id) {
  const ref = refs[id]
  assert(ref, 'Tidak ada koordinat untuk '+id)
  if (Array.isArray(ref)) return ref
  if (rows.has(ref)) return location(ref)
  const station = stationCoordinates(id,ref)
  if (station) return station
  if (plans.has(ref)) return plans.get(ref)
  const [line,index] = ref.split(':')
  return tracks.get(line)[index]
}

const manual = new Map([
  ['L-19', 'Usulan Tanjung Barat ditempatkan manual pada jalur L, terpisah dari stasiun aktif.'],
  ['PT-08', 'Usulan Tebet ditempatkan manual pada jalur PT, terpisah dari stasiun aktif.'],
])

export function checkStation({properties:p,geometry}) {
  if (geometry.type !== 'Point' || p.source_type !== 'existing_corridor') return
  if (manual.has(p.key)) {
    assert.deepEqual(geometry.coordinates, location(p.key),p.key)
    return
  }
  const id = p.source.match(/^stations\.geojson#(.+)$/)?.[1]
  const station = stationCoordinates(p.key,id)
  assert(station,p.key+' sumber stasiun tidak dikenal')
  const meters = distance(geometry.coordinates,station,{units:'meters'})
  assert(meters <= 1,p.key+' bergeser '+meters.toFixed(2)+' m dari '+id)
}

const same = (a,b) => a[0] === b[0] && a[1] === b[1]
function segmentCoordinates(from,to,key) {
  const start = location(from), end = location(to)
  assert.notDeepEqual(start,end,key)
  let middle = overrides.get(key) ?? []
  // Ekspor Senen melintasi titik tujuan beberapa kali. Pertahankan lintasan pertama.
  if (key === 'J-07>J-06') {
    const arrival = middle.findIndex(xy => same(xy,end))
    if (arrival >= 0) middle = middle.slice(0,arrival)
  }
  const clean = [start,...middle,end].filter((xy,i,a) => !i || !same(xy,a[i-1]))
  assert(clean.length >= 2,key)
  return clean
}

function syncPoints() {
  const changed = []
  for (const [id,{geometry,properties}] of points) {
    if (properties.source_type === 'existing_corridor') continue
    const [x,y] = location(id)
    const [lon,lat] = geometry.coordinates
    if (x !== lon || y !== lat) changed.push([id,[lon,lat]])
  }
  for (const [id,xy] of changed) refs[id] = xy
  for (const [id,{geometry,properties}] of points) {
    if (properties.source_type !== 'existing_corridor') assert.deepEqual(location(id),geometry.coordinates,id)
  }
  console.log('Titik berubah:',changed.length)
}

export function buildNetwork() {
  const features = []
  const eligible = id => rows.get(id).tier || rows.get(id).status === 'cek'
  for (const line of catalog.lines) {
    for (const {id} of line.stations) {
      if (!eligible(id)) continue
      const point = points.get(id)
      assert(point,id)
      features.push({...point,geometry:{type:'Point',coordinates:location(id)}})
    }
    for (const path of line.jalur ?? []) {
      for (let i=1; i<path.length; i++) {
        const from = path[i-1], to = path[i]
        if (!eligible(from) && !eligible(to) && !isPlanConnector(from,to)) continue
        const key = from+'>'+to
        const segment = lines.get(key)
        assert(segment,key)
        const coordinates = segmentCoordinates(from,to,key)
        features.push({...segment,geometry:{type:'LineString',coordinates}})
      }
    }
  }
  assert.equal(features.length,points.size+lines.size)
  const result = parseSnapped(catalog,{type:'FeatureCollection',features})
  for (const feature of result.features) {
    const p = feature.properties
    p.line = p.ids[0].split('-')[0]
    p.hex = catalog.lines.find(l => l.id === p.line).hex
    p.stops = p.ids.map(id => {
      const {nama,kode_pdf,simpul} = rows.get(id)
      return {id,nama,kode_pdf,simpul}
    })
    if (p.source_type === 'indicative_pdf') p.notes.push(estimate)
    if (manual.has(p.key)) {
      p.source = 'Penempatan manual QGIS · '+p.key
      p.notes.push(manual.get(p.key))
    }
    checkStation(feature)
    Object.assign(p,p.ids.length === 1 ? {id:p.ids[0]} : {from:p.ids[0],to:p.ids[1]})
  }
  return result
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const sync = process.argv.includes('--sync-points')
  if (sync) syncPoints()
  const data = buildNetwork()
  if (sync) {
    const entries = Object.entries(refs).map(([key,value]) =>
      '  '+JSON.stringify(key)+': '+JSON.stringify(value).replace(',',', '))
    writeFileSync(new URL('docs/jutpi3/coordinates.json',root),'{\n'+entries.join(',\n')+'\n}\n')
  }
  console.log(data.warnings)
  const output = ['{"type":"FeatureCollection","features":[',
    data.features.map(f => JSON.stringify(f)).join(',\n'),
    '],"warnings":'+JSON.stringify(data.warnings)+'}']
  writeFileSync(new URL('public/data/jutpi3.geojson',root),output.join('\n')+'\n')
}
