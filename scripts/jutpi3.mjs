import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const range = (line, start, end) => Array.from({length: end-start+1},
  (_, i) => line + '-' + String(start+i).padStart(2,'0'))
const tiers = [
  {B:[25], C:[8,11], R:[3,5,15,19], T:[[12,14]], J:[[1,10]], M:[[21,30]],
    BK:[5,[16,21]], CB:[5], S:[[12,30]], LT:[[15,19]]},
  {CB:[[14,19]], M:[[1,7]], S:[[31,50]], LT:[[1,14]], LB:[[1,6]], TB:[[1,48]],
    DC:[[1,11]], BE:[[1,12]], LL:[[1,7]], LJ:[[1,6]]},
  {BA:[[1,37]], DT:[[1,32]], PT:[[1,28]], TC:[[1,13]], L:[[1,47]], BG:[[1,25]], BT:[[1,4]]}
]

export function audit(html) {
  const db = JSON.parse(html.match(/const db=(.*);\s*$/m)[1])
  const rows = db.lin.flatMap(l => l.stasiun)
  const byId = new Map(rows.map(s => [s.id,s]))
  assert.equal(byId.size, rows.length)
  assert.equal(rows.length,566)
  const line = id => db.lin.find(l => l.id === id)
  assert.deepEqual(line('S').jalur, [[...range('S',1,42),'S-01'],['S-06',...range('S',43,50)]])
  assert.equal(byId.get('S-30').nama,'Jakarta Kota')
  assert.deepEqual(line('BG').jalur,[[...range('BG',1,25),'BG-01']])
  assert.equal(line('BT').jalur,null)
  assert.equal(byId.get('C-awal').simpul,byId.get('C-16').simpul)
  const assigned = new Map()
  tiers.forEach((rules,i) => {
    for (const [lin, groups] of Object.entries(rules)) {
      for (const group of groups) {
        const [a,b] = Array.isArray(group) ? group : [group,group]
        for (const id of range(lin,a,b)) {
          assert(!assigned.has(id),id)
          assert.equal(byId.get(id)?.layanan_aktif,false,id)
          assigned.set(id,i+1)
        }
      }
    }
  })
  const notes = {
    'BA-19':'Periksa hubungan ke M-16 Istora',
    'TB-34':'S-04 Pulomas juga memakai simpul TB-34',
    'TB-25':'Periksa hubungan ke C-12 Tanah Abang',
    'TB-27':'Periksa hubungan ke B-07 Gondangdia',
    'DT-28':'Simpul T-09 juga dipakai DT-29',
    'DT-29':'Simpul T-09 juga dipakai DT-28',
    'S-34':'Belum tertaut ke C-05 dan J-05',
    'CB-15':'Gunung Putri terpisah dari LT-16',
    'LT-16':'Gunung Putri terpisah dari CB-15',
    'BE-11':'Periksa ejaan Bojong Menteng',
    'S-13':'Label tidak tersedia',
    'S-15':'Periksa status Karet'
  }
  const lines = db.lin.filter(l => tiers.some(t => t[l.id])).map(l => ({
    id:l.id, hex:l.hex, jalur:l.jalur,
    stations:l.stasiun.filter(s => s.id !== 'C-awal').map(s => {
      const {id,kode_pdf,nama,simpul,layanan_aktif,simpul_aktif,cek_label} = s
      const flags = []
      if (cek_label) flags.push('cek_label')
      if (layanan_aktif === null) flags.push('layanan_aktif null')
      if (simpul_aktif === null) flags.push('simpul_aktif null')
      if (s.bagian === 'Lanjutan L43') flags.push(s.bagian)
      const tier = assigned.get(id) ?? null
      const status = tier ? 'rencana' : layanan_aktif ? 'aktif' : id === 'B-06' ? 'antarkota' : 'cek'
      if (status === 'cek') assert(['S-08','S-09','S-10'].includes(id))
      const note = notes[id] ?? (l.id === 'LL' ? l.catatan : null)
      return {id,kode_pdf,nama,simpul,note,tier,status,flags,layanan_aktif,simpul_aktif,cek_label}
    })
  }))
  for (const l of lines) if (l.id === 'C') l.jalur[0][0] = 'C-16'
  return {sha256:createHash('sha256').update(html).digest('hex'), lines}
}

function coordinateSource({source,source_type,verified,accuracy_m,osm_id}) {
  assert(typeof source === 'string' && source.trim(), 'source wajib diisi')
  assert(['osm_verified','existing_corridor','indicative_pdf'].includes(source_type), 'source_type tidak valid')
  assert.equal(typeof verified,'boolean','verified harus boolean')
  if (source_type === 'osm_verified') assert(verified,'osm_verified memerlukan verified=true')
  if (source_type === 'indicative_pdf') assert(!verified,'indicative_pdf memerlukan verified=false')
  const metadata = {source,source_type,verified}
  if (accuracy_m !== undefined) {
    assert(Number.isFinite(accuracy_m) && accuracy_m >= 0,'accuracy_m harus angka nonnegatif')
    metadata.accuracy_m = accuracy_m
  }
  if (osm_id !== undefined) {
    assert.equal(typeof osm_id,'string','osm_id harus string')
    metadata.osm_id = osm_id
  }
  return metadata
}

export function isPlanConnector(from,to) {
  return from === 'BK-14' && to === 'BK-15'
}

export function parseSnapped(catalog, geo) {
  assert.equal(geo.type,'FeatureCollection')
  assert(!geo.crs || geo.crs.properties?.name === 'urn:ogc:def:crs:OGC:1.3:CRS84')
  const stations = new Map(catalog.lines.flatMap(l => l.stations.map(s => [s.id,s])))
  const edges = new Set()
  for (const l of catalog.lines) for (const path of l.jalur ?? []) {
    path.slice(1).forEach((id,i) => edges.add(path[i]+'>'+id))
  }
  const used = new Set()
  const warnings = []
  const features = geo.features.map(f => {
    assert.equal(f.type,'Feature')
    const {type,coordinates} = f.geometry
    const {id,from,to} = f.properties
    const metadata = coordinateSource(f.properties)
    let key, endpoints
    if (type === 'Point') {
      key = id
      endpoints = [stations.get(id)]
    } else {
      assert.equal(type,'LineString')
      key = from+'>'+to
      assert(edges.has(key),key)
      assert(coordinates.length >= 2)
      endpoints = [stations.get(from),stations.get(to)]
    }
    const positions = type === 'Point' ? [coordinates] : coordinates
    positions.forEach(([lon,lat],index) => {
      assert(Number.isFinite(lon) && Number.isFinite(lat) &&
        lon >= 105 && lon <= 108 && lat >= -8 && lat <= -5, 'Periksa WGS84 [lon,lat] ' + key)
      if (lon < 106.4 || lon > 107.3 || lat < -6.8 || lat > -5.9) {
        warnings.push({code:'outside_jabodetabek',key,index,coordinates:[lon,lat]})
      }
    })
    assert(!used.has(key),key)
    used.add(key)
    assert(endpoints.every(s => s && s.status !== 'antarkota'),key)
    const planned = endpoints.filter(s => s.tier)
    const connector = type === 'LineString' && isPlanConnector(from,to)
    assert(connector || planned.length || endpoints.some(s => s.status === 'cek'),key)
    const tier = connector ? 1 : Math.max(...planned.map(s => s.tier),0) || null
    const flags = endpoints.flatMap(s => s.flags.map(flag => s.id+' '+flag))
    const defaultOff = endpoints.some(s => s.status === 'cek' || s.flags.includes('Lanjutan L43'))
    const needsCheck = endpoints.some(s => s.tier && s.flags.some(flag => flag !== 'Lanjutan L43'))
    return {type:'Feature',geometry:f.geometry, properties:{key,...metadata,tier,flags,defaultOff,needsCheck,
      notes:endpoints.filter(s => s.note).map(s => s.id+' '+s.note),
      reviewOnly:flags.length > 0, ids:endpoints.map(s => s.id)}}
  })
  return {type:geo.type,features,warnings}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, ,mode,input] = process.argv
  const file = new URL('../docs/jutpi3/catalog.json',import.meta.url)
  const raw = readFileSync(input,'utf8')
  if (mode === 'audit') {
    const catalog = audit(raw)
    writeFileSync(file,JSON.stringify(catalog,null,2)+'\n')
    for (const path of catalog.lines.find(l => l.id === 'S').jalur) console.log(path.join(' → '))
    for (const tier of [1,2,3]) {
      const rows = catalog.lines.flatMap(l => l.stations).filter(s => s.tier === tier)
      console.log(tier,new Set(rows.map(s => s.id.split('-')[0])).size,rows.length,
        rows.filter(s => s.flags.length).map(s => s.kode_pdf))
    }
  } else {
    assert.equal(mode,'snap')
    console.log(JSON.stringify(parseSnapped(JSON.parse(readFileSync(file,'utf8')),JSON.parse(raw))))
  }
}
