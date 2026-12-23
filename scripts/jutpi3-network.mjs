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
const oldRoutes = dataset('planned-lines')
const same = (a,b) => a[0] === b[0] && a[1] === b[1]
const estimate = 'Perkiraan area kelurahan/koridor (indikatif)'

function location(id) {
  const ref = refs[id]
  assert(ref, 'Tidak ada koordinat untuk '+id)
  if (Array.isArray(ref)) return {xy:ref, source:'Area '+id}
  if (rows.has(ref)) return location(ref)
  if (stations.has(ref)) return {xy:stations.get(ref),source:'stations.geojson#'+ref,active:true}
  if (plans.has(ref)) return {xy:plans.get(ref),source:'planned-stations.geojson#'+ref}
  const [line,index] = ref.split(':')
  const xy = tracks.get(line)?.[index]
  assert(xy,ref)
  return {xy,source:'Perkiraan pada lines.geojson#'+ref}
}

function section(track,a,b) {
  const first = track.findIndex(c => same(c,a))
  const last = track.findIndex(c => same(c,b))
  if (first < 0 || last < 0) return
  const slice = track.slice(Math.min(first,last),Math.max(first,last)+1)
  return first < last ? slice : slice.reverse()
}

function segment(line,from,to) {
  const a = location(from).xy, b = location(to).xy
  assert(!same(a,b),from+'>'+to)
  const active = {
    B:'bogor', C:'cikarang', R:'rangkasbitung',
    J:from === 'J-04' ? null : Number(from.slice(2)) >= 5 ? 'cikarang-senen' : 'tanjung-priok',
    LT:Number(from.slice(3)) >= 15 && 'nambo',
    BK:from < 'BK-14' && 'bekasi', CB:from < 'CB-13' && 'cibubur',
    S:from >= 'S-07' && from <= 'S-10' && 'lrt-jakarta'
  }[line]
  if (active) {
    const coordinates = section(tracks.get(active),a,b)
    assert(coordinates,from+'>'+to)
    return {coordinates,source:'lines.geojson#'+active,active:true}
  }
  for (const [ref,track] of oldRoutes) {
    const coordinates = section(track,a,b)
    if (coordinates?.length === 2) return {coordinates,source:'planned-lines.geojson#'+ref}
  }
  return {coordinates:[a,b],source:'Koridor '+from+' → '+to}
}

export function buildNetwork() {
  const features = []
  function add(type,coordinates,ids,source,active) {
    const source_type = active ? 'existing_corridor' : 'indicative_pdf'
    features.push({type:'Feature',geometry:{type,coordinates},properties:{
      ...ids,source,source_type,verified:false
    }})
  }
  const eligible = id => rows.get(id).tier || rows.get(id).status === 'cek'
  for (const line of catalog.lines) {
    for (const {id} of line.stations) {
      if (!eligible(id)) continue
      const {xy,source,active} = location(id)
      add('Point',xy,{id},source,active)
    }
    for (const path of line.jalur ?? []) {
      for (let i=1; i<path.length; i++) {
        const from = path[i-1], to = path[i]
        if (!eligible(from) && !eligible(to) && !isPlanConnector(from,to)) continue
        const {coordinates,source,active} = segment(line.id,from,to)
        add('LineString',coordinates,{from,to},source,active)
      }
    }
  }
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
  const data = buildNetwork()
  console.log(data.warnings)
  const output = ['{"type":"FeatureCollection","features":[',
    data.features.map(f => JSON.stringify(f)).join(',\n'),
    '],"warnings":'+JSON.stringify(data.warnings)+'}']
  writeFileSync(new URL('public/data/jutpi3.geojson',root),output.join('\n')+'\n')
}
