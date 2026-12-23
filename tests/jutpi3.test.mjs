import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parseSnapped } from '../scripts/jutpi3.mjs'
import { checkStation, location } from '../scripts/jutpi3-network.mjs'

const catalog = JSON.parse(readFileSync(new URL('../docs/jutpi3/catalog.json', import.meta.url)))
const rows = catalog.lines.flatMap(l => l.stations)
const parse = (...features) => parseSnapped(catalog, {type:'FeatureCollection',features}).features
const point = (id,coordinates=[106.8,-6.2]) => ({
  type:'Feature',properties:{id,source:'test',source_type:'osm_verified',verified:true},geometry:{type:'Point',coordinates}
})
const edge = (from,to) => ({
  type:'Feature',properties:{from,to,source:'test',source_type:'osm_verified',verified:true},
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

test('Visibilitas dan peringatan seluruh titik katalog', () => {
  const selected = rows.filter(s => s.tier || s.status === 'cek')
  const results = parse(...selected.map(s => point(s.id))).map(f => f.properties)
  const keys = field => results.filter(p => p[field]).map(p => p.key).sort()
  assert.deepEqual(keys('defaultOff'), ['L-44','L-45','L-46','L-47','S-08','S-09','S-10'])
  assert.deepEqual(keys('needsCheck'), [
    'BA-17','BK-05','C-08','C-11','CB-05','DT-28','LT-16','M-28','PT-08','PT-10',
    'PT-12','PT-14','R-15','R-19','S-13','S-15','TB-16','TB-25','TB-34'
  ])
  for (const p of results) assert.equal(p.reviewOnly,p.flags.length > 0)
})

test('Segmen mewarisi flag tanpa menyembunyikan sambungan ke stasiun aktif', () => {
  const features = parse(edge('L-42','L-43'),edge('L-43','L-44'),edge('S-07','S-08'),
    edge('S-11','S-12'),edge('S-12','S-13'),edge('S-13','S-14'))
  assert.deepEqual(features.map(({properties:p}) => [p.defaultOff,p.needsCheck]), [
    [false,false],[true,false],[true,false],[false,false],[false,true],[false,true]
  ])
})

test('Sumber dan akurasi titik serta segmen', () => {
  for (const feature of [point('M-28'),edge('S-12','S-13')]) {
    const read = props => parse({...feature,properties:{...feature.properties,...props}})[0].properties
    for (const source_type of [undefined,'pdf']) assert.throws(() => read({source_type}), /source_type/)
    for (const verified of [false,undefined,'true']) assert.throws(() => read({verified}), /verified/)
    assert.throws(() => read({source_type:'indicative_pdf',verified:true}), /verified/)
    const pdf = read({source_type:'indicative_pdf',verified:false})
    assert.equal(pdf.source_type,'indicative_pdf')
    assert.equal(pdf.verified,false)
    assert(!('osm_id' in pdf || 'accuracy_m' in pdf))
    for (const verified of [false,true]) {
      assert.equal(read({source_type:'existing_corridor',verified}).verified,verified)
    }
    for (const accuracy_m of [-1,Infinity,NaN,'1',null]) assert.throws(() => read({accuracy_m}), /accuracy_m/)
    assert.throws(() => read({osm_id:42}), /osm_id/)
    const osm = read({accuracy_m:0,osm_id:'node/42'})
    assert.equal(osm.osm_id,'node/42')
    assert.equal(osm.accuracy_m,0)
    assert.equal(osm.source_type,'osm_verified')
    assert.equal(osm.verified,true)
  }
})

test('Batas inklusif dan peringatan untuk setiap koordinat di luar Jabodetabek', () => {
  const run = (...features) => parseSnapped(catalog,{type:'FeatureCollection',features})
  assert.deepEqual(run(point('S-12',[106.4,-6.8]),point('S-13',[107.3,-5.9])).warnings,[])
  const line = edge('S-12','S-13')
  line.geometry.coordinates.splice(1,0,[108,-5])
  const result = run(point('S-12',[105,-8]),line)
  assert.equal(result.features.length,2)
  assert.deepEqual(result.warnings,[
    {code:'outside_jabodetabek',key:'S-12',index:0,coordinates:[105,-8]},
    {code:'outside_jabodetabek',key:'S-12>S-13',index:1,coordinates:[108,-5]}
  ])
  line.geometry.coordinates[1] = [108.01,-6]
  assert.throws(() => run(line), /WGS84/)
})

const network = JSON.parse(readFileSync(new URL('../public/data/jutpi3.geojson',import.meta.url)))
const points = new Map()
const segments = new Map()
for (const f of network.features) {
  const target = f.geometry.type === 'Point' ? points : segments
  target.set(f.properties.key,f)
}

test('Ketiga tier lengkap, indikatif diberi catatan dan peringatan hanya di Rangkasbitung', async () => {
  const {buildNetwork} = await import('../scripts/jutpi3-network.mjs')
  assert.deepEqual(network,buildNetwork())
  const checked = parseSnapped(catalog,network)
  assert.deepEqual(checked.warnings.map(w => w.key),['LL-07','LL-06>LL-07'])
  assert.deepEqual(new Set(points.keys()),new Set(rows.filter(s => s.tier || s.status === 'cek').map(s => s.id)))
  for (const {properties:p} of network.features) {
    assert.equal(p.verified,false)
    if (p.source_type === 'indicative_pdf') {
      assert(p.notes.includes('Perkiraan area kelurahan/koridor (indikatif)'))
    } else assert.equal(p.source_type,'existing_corridor')
  }
  for (const [tier,total,edges] of [[1,62,70],[2,137,132],[3,186,177],[null,3,4]]) {
    assert.equal([...points.values()].filter(f => f.properties.tier === tier).length,total)
    assert.equal([...segments.values()].filter(f => f.properties.tier === tier).length,edges)
  }
})

test('Setiap sisi rencana mengikuti jalur dan tepat bertemu titik di kedua ujung', () => {
  for (const line of catalog.lines) for (const path of line.jalur ?? []) {
    for (let i=1; i<path.length; i++) {
      const from = path[i-1], to = path[i]
      if (!points.has(from) && !points.has(to)) continue
      const key = from+'>'+to
      assert(segments.has(key), key)
      const xy = segments.get(key).geometry.coordinates
      if (points.has(from)) assert.deepEqual(xy[0],points.get(from).geometry.coordinates,key)
      if (points.has(to)) assert.deepEqual(xy.at(-1),points.get(to).geometry.coordinates,key)
    }
  }
  assert(!segments.has('S-42>S-43'))
  assert(segments.has('S-06>S-43') && segments.has('S-42>S-01') && segments.has('BG-25>BG-01'))
  assert(![...segments.keys()].some(key => key.startsWith('BT-')))
})

test('Bekasi Barat sampai Cibatu tersambung, Nambo mengikuti rel aktif sampai Citayam', () => {
  const rails = JSON.parse(readFileSync(new URL('../public/data/lines.geojson',import.meta.url)))
  const track = id => rails.features.find(f => f.properties.id === id).geometry.coordinates
  function trace(line,start,end) {
    const result = []
    for (let i=start; i<end; i++) {
      const xy = segments.get(line+'-'+i+'>'+line+'-'+(i+1)).geometry.coordinates
      if (result.length) assert.deepEqual(result.pop(),xy[0])
      result.push(...xy)
    }
    return result
  }
  const bk = trace('BK',14,21)
  assert.deepEqual(bk[0],track('bekasi').at(-1))
  assert.deepEqual(bk.at(-1),points.get('BK-21').geometry.coordinates)
  assert.deepEqual(trace('LT',15,19),track('nambo').slice().reverse())
  assert.deepEqual(segments.get('LT-14>LT-15').geometry.coordinates.at(-1),track('nambo').at(-1))
  assert.notDeepEqual(points.get('CB-15').geometry.coordinates,points.get('LT-16').geometry.coordinates)
})

test('Semua 415 referensi kanonis terpakai dan lengkungan manual tetap utuh', () => {
  const source = name => JSON.parse(readFileSync(
    new URL('../docs/jutpi3/'+name+'-qgis-fixed.geojson',import.meta.url),
  )).features
  const qgisPoints = source('points')
  const qgisLines = source('lines')
  assert.equal(qgisPoints.length,points.size)
  assert.equal(qgisLines.length,segments.size)
  const refs = JSON.parse(readFileSync(new URL('../docs/jutpi3/coordinates.json',import.meta.url)))
  const used = new Set(points.keys())
  const restored = ['J-06','TB-29','S-09','S-14','PT-12']
  for (const {properties:p,geometry} of qgisPoints) {
    const xy = points.get(p.id).geometry.coordinates
    assert.deepEqual(xy,location(p.id),p.id)
    if (restored.includes(p.id)) assert.equal(refs[p.id],p.source.split('#')[1])
    else assert.deepEqual(xy,geometry.coordinates,p.id)
  }
  const stations = JSON.parse(readFileSync(new URL('../public/data/stations.geojson',import.meta.url)))
  const manggarai = stations.features.find(f => f.properties.id === 'manggarai').geometry.coordinates
  for (const {properties:p,geometry} of qgisLines) {
    const actual = segments.get(p.key).geometry.coordinates
    used.add(p.from).add(p.to)
    assert.deepEqual(actual[0],location(p.from),p.key)
    assert.deepEqual(actual.at(-1),location(p.to),p.key)
    const trimmed = ['L-20>L-21','BA-34>BA-35','BA-35>BA-36','DT-10>DT-11']
    const expected = p.key === 'J-07>J-06' ? geometry.coordinates.slice(1,8)
      : geometry.coordinates.slice(trimmed.includes(p.key) ? 2 : 1,-1)
    assert.deepEqual(actual.slice(1,-1),expected,p.key)
  }
  assert.equal(used.size,415)
  assert.deepEqual(used,new Set(Object.keys(refs)))
  assert.equal(segments.get('S-08>S-09').geometry.coordinates.length,4)
  assert.equal(segments.get('S-10>S-11').geometry.coordinates.length,9)
  assert.deepEqual(segments.get('S-10>S-11').geometry.coordinates.at(-1),manggarai)
  assert.deepEqual(segments.get('S-11>S-12').geometry.coordinates[0],manggarai)
})

test('Atribut sumber QGIS tetap utuh dan flag serta catatan berupa teks', () => {
  for (const file of ['points','lines']) {
    const path = new URL('../docs/jutpi3/'+file+'-qgis-fixed.geojson',import.meta.url)
    for (const {properties:p} of JSON.parse(readFileSync(path)).features) {
      const actual = (points.get(p.key) ?? segments.get(p.key)).properties
      for (const [field,value] of Object.entries(actual)) {
        if (['L-19','PT-08'].includes(p.key) && ['source','notes'].includes(field)) {
          assert.match(String(value),/manual/)
          continue
        }
        if (field === 'flags' || field === 'notes') {
          assert(value.every(text => typeof text === 'string'),p.key)
          assert.equal(value.length,p[field].length,p.key)
        } else assert.deepEqual(value,p[field],p.key+' '+field)
      }
    }
  }
})

test('Hanya dua posisi manual dikecualikan dari toleransi stasiun 1 m', () => {
  const existing = [...points.values()].filter(f => f.properties.source_type === 'existing_corridor')
  assert.equal(existing.length,72)
  for (const point of existing) {
    checkStation(point)
    const p = point.properties
    const moved = structuredClone(point)
    moved.geometry.coordinates[0] += 0.001
    assert.throws(() => checkStation(moved))
    if (['L-19','PT-08'].includes(p.key)) {
      assert(!p.source.includes('stations.geojson'))
      assert.match(p.notes.join(' '),/terpisah/)
    } else assert.match(p.source,/^stations\.geojson#/)
  }
})

// Open polylines may only touch at the shared endpoint of adjacent edges.
function simple(coords) {
  const cross = ([x,y],[u,v],[a,b]) => (u-x)*(b-y)-(v-y)*(a-x)
  const overlaps = (a,b,c,d) => Math.max(a,b)>=Math.min(c,d) && Math.max(c,d)>=Math.min(a,b)
  for (let i=1;i<coords.length;i++) {
    const a=coords[i-1], b=coords[i]
    if (String(a)===String(b)) return false
    for (let j=i+1;j<coords.length;j++) {
      const c=coords[j-1], d=coords[j]
      if (j===i+1) {
        if (cross(a,b,d)===0 && (b[0]-a[0])*(d[0]-b[0])+(b[1]-a[1])*(d[1]-b[1])<0) return false
      } else if ([0,1].every(k=>overlaps(a[k],b[k],c[k],d[k])) &&
        cross(a,b,c)*cross(a,b,d)<=0 && cross(c,d,a)*cross(c,d,b)<=0) return false
    }
  }
  return true
}

test('383 garis sederhana tanpa langkah nol, persilangan atau putar balik', () => {
  assert(!simple([[0,0],[1,1],[0,1],[1,0]]))
  assert(!simple([[0,0],[1,0],[0.5,0]]))
  assert(!simple([[0,0],[0,0],[1,0]]))
  assert.equal(segments.size,383)
  for (const [key,f] of segments) assert(simple(f.geometry.coordinates),key)
})
