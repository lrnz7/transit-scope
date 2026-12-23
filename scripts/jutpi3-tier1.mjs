import assert from 'node:assert/strict'
import {readFileSync, writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {parseSnapped} from './jutpi3.mjs'

const root = new URL('../', import.meta.url)
const read = path => JSON.parse(readFileSync(new URL(path, root), 'utf8'))
const catalog = read('docs/jutpi3/catalog.json')
const rows = new Map(catalog.lines.flatMap(line => line.stations.map(s => [s.id,s])))
const sources = {
  'J-10':'jatinegara', 'J-09':'pondok-jati', 'J-08':'kramat', 'J-07':'gang-sentiong',
  'J-06':'pasar-senen', 'J-05':'kemayoran', 'J-04':'rajawali', 'J-03':'ancol',
  'J-02':'jakarta-international-stadium', 'J-01':'tanjung-priok',
  'LT-15':'nambo', 'LT-17':'cibinong', 'LT-18':'pondok-rajeg', 'LT-19':'citayam',
  'M-20':'bundaran-hi', 'M-21':'plan-thamrin', 'M-22':'plan-monas', 'M-23':'plan-harmoni',
  'M-26':'plan-glodok', 'M-27':'jakarta-kota', 'M-28':'kampung-bandan',
  'M-29':'plan-ancol-park', 'M-30':'plan-ancol-marina',
  'BK-16':'plan-tambun-selatan', 'BK-20':'plan-cikarang-barat', 'BK-21':'plan-cibatu',
  'S-11':'manggarai', 'S-12':'plan-guntur', 'S-14':'dukuh-atas', 'S-18':'tanah-abang',
  'S-23':'plan-duri-kepa', 'S-26':'pesing', 'S-27':'plan-tubagus-angke',
  'S-29':'angke', 'S-30':'jakarta-kota'
}
const paths = {
  'cikarang-senen': ['J-10','J-09','J-08','J-07','J-06','J-05','J-04'],
  'tanjung-priok': ['J-03','J-02','J-01'],
  nambo: ['LT-17','LT-18','LT-19'],
  'plan-m-n': ['M-20','M-21','M-22','M-23'],
  'plan-s': ['S-11','S-12'],
  'plan-bk': ['BK-20','BK-21']
}

function dataset(kind) {
  return new Map(['','planned-'].flatMap(prefix => {
    const file = prefix+kind+'.geojson'
    return read('public/data/'+file).features.map(f => [f.properties.id, {
      coordinates:f.geometry.coordinates, source:file+'#'+f.properties.id,
      source_type:prefix ? 'indicative_pdf' : 'existing_corridor', verified:false
    }])
  }))
}

export function tierOne() {
  const stations = dataset('stations')
  const lines = dataset('lines')
  const features = []
  const point = id => stations.get(sources[id]).coordinates
  for (const [id,ref] of Object.entries(sources)) {
    const {coordinates,...source} = stations.get(ref)
    if (rows.get(id).tier === 1) features.push({
      type:'Feature',geometry:{type:'Point',coordinates},properties:{id,...source}
    })
  }
  function route(ref,ids) {
    const {coordinates:track,...source} = lines.get(ref)
    const index = id => track.findIndex(([x,y]) => x === point(id)[0] && y === point(id)[1])
    for (const [i,to] of ids.slice(1).entries()) {
      const from = ids[i]
      const a = index(from), b = index(to)
      assert(a >= 0 && b >= 0 && a !== b,ref+' '+from+' '+to)
      const coordinates = track.slice(Math.min(a,b),Math.max(a,b)+1)
      if (a > b) coordinates.reverse()
      features.push({type:'Feature',geometry:{type:'LineString',coordinates},properties:{from,to,...source}})
    }
  }
  for (const [ref,ids] of Object.entries(paths)) route(ref,ids)
  route('plan-m-n',['M-26','M-27'])
  route('plan-m-n',['M-29','M-30'])
  const result = parseSnapped(catalog,{type:'FeatureCollection',features})
  for (const {properties:p} of result.features) {
    assert.equal(p.tier,1)
    p.line = p.ids[0].split('-')[0]
    p.hex = catalog.lines.find(l => l.id === p.line).hex
    p.stops = p.ids.map(id => {
      const {nama,kode_pdf,simpul} = rows.get(id)
      return {id,nama,kode_pdf,simpul}
    })
    Object.assign(p,p.ids.length === 1 ? {id:p.ids[0]} : {from:p.ids[0],to:p.ids[1]})
  }
  return result
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const data = tierOne()
  console.log('warnings',data.warnings)
  assert.equal(data.warnings.length,0)
  const missing = [...rows.values()].filter(s => s.tier === 1 && !sources[s.id])
  const report = ['# Tier 1 · missing_coords','','ID | Kode PDF | Stasiun','---|---|---',
    ...missing.map(s => [s.id,s.kode_pdf,s.nama].join(' | '))]
  writeFileSync(new URL('docs/jutpi3/missing_coords.md',root),report.join('\n')+'\n')
  writeFileSync(new URL('public/data/jutpi3-tier1.geojson',root),JSON.stringify(data,null,2)+'\n')
}
