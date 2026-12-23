import assert from 'node:assert/strict'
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

function location(id) {
  const ref = refs[id]
  assert(ref, 'Tidak ada koordinat untuk '+id)
  if (Array.isArray(ref)) return ref
  if (rows.has(ref)) return location(ref)
  if (stations.has(ref)) return stations.get(ref)
  if (plans.has(ref)) return plans.get(ref)
  const [line,index] = ref.split(':')
  return tracks.get(line)[index]
}

function endpoint(id, qgisPosition) {
  if (id === 'S-11' || points.has(id)) return location(id)
  return qgisPosition
}

function syncPoints() {
  const changed = []
  for (const [id,{geometry}] of points) {
    const [x,y] = location(id)
    const [lon,lat] = geometry.coordinates
    if (x !== lon || y !== lat) changed.push([id,[lon,lat]])
  }
  for (const [id,xy] of changed) refs[id] = xy
  for (const [id,{geometry}] of points) assert.deepEqual(location(id),geometry.coordinates,id)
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
        const raw = segment.geometry.coordinates
        const start = endpoint(from,raw[0])
        const end = endpoint(to,raw.at(-1))
        assert.notDeepEqual(start,end,key)
        const coordinates = [start,...(overrides.get(key) ?? []),end]
        features.push({...segment,geometry:{type:'LineString',coordinates}})
      }
    }
  }
  assert.equal(features.length,points.size+lines.size)
  const result = parseSnapped(catalog,{type:'FeatureCollection',features})
  for (const {properties:p} of result.features) {
    p.line = p.ids[0].split('-')[0]
    p.hex = catalog.lines.find(l => l.id === p.line).hex
    p.stops = p.ids.map(id => {
      const {nama,kode_pdf,simpul} = rows.get(id)
      return {id,nama,kode_pdf,simpul}
    })
    if (p.source_type === 'indicative_pdf') p.notes.push(estimate)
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
