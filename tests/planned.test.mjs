import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { validatePlanned } from '../scripts/validate-geojson.mjs'
import { loadNetwork } from '../src/lib/network.ts'
import { lineStyle, lineTitle, loadPlanned, planModes, visibleProposal } from '../src/lib/planned.ts'
import { analyze } from '../src/lib/scoring.ts'

const modes = { krl: true, mrt: true, lrt: true, local: true }
const read = (path) => JSON.parse(readFileSync(new URL('../public' + path, import.meta.url)))

test('Pemuatan overlay tidak mengubah laporan di titik usulan atau pin awal', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async (url) => Response.json(read(url)))
  const network = await loadNetwork()
  assert.deepEqual(
    fetch.mock.calls.map((c) => c.arguments[0]),
    ['/data/stations.geojson', '/data/lines.geojson'],
  )
  const points = [
    [106.8187, -6.2066],
    [106.881, -6.383],
    [106.99, -6.395],
    [106.823, -6.183],
    [107.16908651762935, -6.325167215701708],
  ]
  const reports = () =>
    points.flatMap((point) =>
      [network.modes, ['KRL'], []].map((modes) => analyze(point, network.stations, modes)),
    )
  const before = reports()
  const overlay = await loadPlanned(new AbortController().signal)
  assert(overlay.some((f) => f.geometry.type === 'LineString'))
  for (const xy of points.slice(3)) {
    assert(
      overlay.some(
        (f) => f.geometry.type === 'Point' && String(f.geometry.coordinates) === String(xy),
      ),
    )
  }
  assert.deepEqual(reports(), before)
  assert.deepEqual([before[0].score, before[3].score, before[6].score], [98, 14, 0])
  assert.equal(fetch.mock.calls.at(-1).arguments[0], '/data/jutpi3.geojson')
  assert(
    overlay.every(
      (f) => !network.stationById.has(f.properties.key) && !network.lineById.has(f.properties.key),
    ),
  )
})

test('Validator menolak status, koordinat, sumber dan referensi rencana yang salah', () => {
  const lines = read('/data/planned-lines.geojson')
  const points = read('/data/planned-stations.geojson')
  validatePlanned(points, lines)
  for (const change of [
    { status: 'active' },
    { source: '' },
    { disclaimer: '' },
    { corridors: ['unknown'] },
  ]) {
    const copy = structuredClone(points)
    Object.assign(copy.features[0].properties, change)
    assert.throws(() => validatePlanned(copy, lines))
  }
  lines.features[0].geometry.coordinates[0].reverse()
  assert.throws(() => validatePlanned(points, lines))
})

test('Filter visual hanya menyembunyikan data parsial dan menolak garis BT', () => {
  const features = read('/data/jutpi3.geojson').features
  const warning = features.find(f => f.properties.needsCheck)
  const partial = structuredClone(warning)
  Object.assign(partial.properties, {tier:null,defaultOff:true,needsCheck:false})
  const bt = structuredClone(features.find(f => f.geometry.type === 'LineString'))
  bt.properties.line = 'BT'
  for (const tier1 of [true,false]) for (const show of [true,false]) {
    const filters = {modes,tier1,tier2:false,tier3:false,partial:show}
    assert.equal(visibleProposal(warning,filters),tier1)
    assert.equal(visibleProposal(partial,filters),show)
    assert.equal(visibleProposal(bt,filters),false)
  }
})

test('Filter tiap tier menjaga peringatan, ring rel aktif dan sambungan BK', () => {
  const features = read('/data/jutpi3.geojson').features
  const select = (tier1,tier2,tier3,partial) =>
    features.filter(f => visibleProposal(f,{modes,tier1,tier2,tier3,partial}))
  const first = select(true,false,false,false)
  assert.equal(first.filter(f => f.properties.line === 'BK' && f.geometry.type === 'LineString').length,7)
  assert(first.every(f => f.geometry.type === 'Point' || !['J','LT'].includes(f.properties.line)))
  const all = select(true,true,true,false)
  assert.equal(all.filter(f => f.geometry.type === 'Point' && f.properties.needsCheck).length,19)
  assert(all.every(f => !f.properties.defaultOff))
  assert.equal(select(true,true,true,true).filter(f => f.geometry.type === 'Point' && f.properties.defaultOff).length,7)
  assert.deepEqual(select(false,true,false,false).every(f => f.properties.tier === 2),true)
  assert.equal(select(false,false,true,false).filter(f => f.geometry.type === 'Point').length,182)
})

test('Legenda moda 2045 mencakup setiap kode tepat sekali dengan pola berbeda', () => {
  const codes = planModes.flatMap(mode => mode.lines)
  assert.equal(codes.length,27)
  assert.equal(new Set(codes).size,27)
  assert.equal(new Set(planModes.map(mode => mode.dash)).size,4)
  assert.notEqual(lineStyle('LT').dashArray,lineStyle('LB').dashArray)
  assert.notEqual(lineStyle('M').dashArray,lineStyle('DT').dashArray)
  assert.equal(lineTitle('DC'),'LRT · DC · Depok–Cileungsi')
  assert.equal(lineTitle('BT'),'Trem · BT · Bogor')
  for (const code of codes) assert(lineTitle(code).split(' · ')[2].length > 0)
})

test('Filter moda hanya menyaring titik dan segmen JUTPI dari moda yang dimatikan', () => {
  const features = read('/data/jutpi3.geojson').features
  const all = { modes, tier1:true, tier2:true, tier3:true, partial:true }
  const visible = features.filter(f => visibleProposal(f,all))
  for (const {id,lines} of planModes) {
    const filters = { ...all, modes:{...modes,[id]:false} }
    const codes = new Set(lines)
    const removed = visible.filter(f => codes.has(f.properties.line))
    assert(removed.some(f => f.geometry.type === 'LineString'))
    assert(removed.some(f => f.geometry.type === 'Point'))
    assert.deepEqual(features.filter(f => visibleProposal(f,filters)),
      visible.filter(f => !codes.has(f.properties.line)))
  }
  const kota = visible.filter(f => f.geometry.type === 'Point' && f.properties.stops[0].simpul === 'B-01')
  const onlyLrt = {...all, modes:{krl:false,mrt:false,lrt:true,local:false}}
  assert.deepEqual(kota.filter(f => visibleProposal(f,onlyLrt)).map(f => f.properties.key),['S-30'])
})

test('Respons JUTPI rusak ditolak sebelum masuk renderer', async t => {
  const sample = read('/data/jutpi3.geojson').features[2]
  let collection
  t.mock.method(globalThis,'fetch', async () => Response.json(collection))
  const run = () => loadPlanned(new AbortController().signal)
  for (const patch of [
    {type:'Point'}, {geometry:null},{geometry:{type:'Polygon',coordinates:[[106,-6],[107,-6]]}},
    ...[null,[],[[106,-6]],[null,[106,-6]],[[109,-6],[107,-6]],[[106,-9],[107,-6]],
      [[106,null],[107,-6]],[[106,-6,0],[107,-6]]].map(coordinates=>({geometry:{type:'LineString',coordinates}})),
    ...[{hex:'bad'},{tier:0},{line:'bad'},{stops:[null]},{flags:[1]},{notes:null},{key:'wrong'}]
      .map(p=>({properties:{...sample.properties,...p}}))
  ]) {
    collection = {type:'FeatureCollection',features:[{...sample,...patch}]}
    await assert.rejects(run,/tidak valid/)
  }
  collection = {type:'Feature',features:[sample]}
  await assert.rejects(run,/tidak valid/)
  collection = {type:'FeatureCollection',features:[sample,sample]}
  await assert.rejects(run,/tidak valid/)
})

test('256 kombinasi filter mempertahankan skor Transit dan SAW', async t => {
  const {saw,nearestGate} = await import('../src/lib/saw.ts')
  t.mock.method(globalThis,'fetch',async url=>Response.json(read(url)))
  const network = await loadNetwork()
  assert.equal(network.stations.length,125)
  assert.equal(network.lines.length,12)
  const snapshot = structuredClone(network)
  const gates = read('/data/toll-gates.geojson').features
  const pins = [[106.8187,-6.2066],[106.881,-6.383],[106.99,-6.395],[106.823,-6.183],[107.16908651762935,-6.325167215701708]]
  const cases = pins.flatMap(pin=>Array.from({length:16},(_,n)=>({
    pin, active:network.modes.filter((_,i)=>n & (1<<i)), toll:nearestGate(pin,gates).score,
  })))
  function scores() {
    return cases.map(({pin,active,toll})=>{
      const {score} = analyze(pin,network.stations,active)
      return [score,saw(active.length?score:null,toll,50,1000)?.score]
    })
  }
  const before = scores()
  const features = await loadPlanned(new AbortController().signal)
  let empty = 0
  for(let n=0;n<256;n++) {
    const [tier1,tier2,tier3,partial,krl,mrt,lrt,local] =
      Array.from({length:8},(_,i)=>Boolean(n & (1<<i)))
    const filters = {tier1,tier2,tier3,partial,modes:{krl,mrt,lrt,local}}
    const actual = features.filter(f=>visibleProposal(f,filters))
    const allowed = planModes.filter(m=>filters.modes[m.id]).flatMap(m=>m.lines)
    const expected = features.filter(({properties:p,geometry:g})=>
      allowed.includes(p.line) && (p.tier ? [tier1,tier2,tier3][p.tier-1] : partial) &&
      (!p.defaultOff || partial) && (g.type==='Point' || (p.source_type==='indicative_pdf' && p.line!=='J')))
    assert.deepEqual(actual,expected)
    if (!actual.length) empty++
    assert.deepEqual(scores(),before)
  }
  assert.equal(empty,42)
  assert.deepEqual(network,snapshot)
})

test('Tujuh pasang lintasan berimpit bergeser simetris sesuai arah, tanpa mengubah data', async () => {
  const {routeOffsets,whiteContrast} = await import('../src/lib/proposalDetails.ts')
  const features = read('/data/jutpi3.geojson').features
  const all = features.filter(f=>visibleProposal(f,{tier1:true,tier2:true,tier3:true,partial:true,modes}))
  const snapshot = structuredClone(all)
  const offsets = routeOffsets(all)
  assert.equal(offsets.size,14)
  for(const [a,b] of [
    ['M-27>M-28','L-46>L-47'],['TB-21>TB-22','BA-13>BA-14'],['L-44>L-45','S-36>S-37'],
    ['DC-01>DC-02','DT-01>DT-02'],['DC-02>DC-03','DT-02>DT-03'],
    ['DT-22>DT-23','TC-01>TC-02'],['DT-21>DT-22','TC-02>TC-03'],
  ]) {
    const [first,second] = [a,b].map(key=>all.find(f=>f.properties.key===key))
    const reversed = String(first.geometry.coordinates[0])===String(second.geometry.coordinates.at(-1))
    assert.equal(Math.abs(offsets.get(a)),4)
    assert.equal(offsets.get(a),offsets.get(b)*(reversed?1:-1))
    assert.equal(routeOffsets([first]).size,0)
  }
  for(const f of all) {
    if (['C','R','L','BA'].includes(f.properties.line)) assert(whiteContrast(f.properties.hex)<3)
    if (f.properties.line==='S') assert(whiteContrast(f.properties.hex)>=3)
  }
  assert.deepEqual(all,snapshot)
})

test('Popup menulis nama dan catatan sebagai teks biasa tanpa metadata mentah', async t => {
  const {proposalPopup} = await import('../src/lib/proposalDetails.ts')
  const payload = '<img src=x onerror=alert(1)>'
  const text = []
  const tags = []
  t.mock.method(globalThis,'fetch',async()=>Response.json({type:'FeatureCollection',features:[point]}))
  const point = read('/data/jutpi3.geojson').features[0]
  point.properties.stops[0].nama = payload
  Object.assign(point.properties,{source:payload,notes:[payload],flags:[payload, 'C-08 simpul_aktif null']})
  const items = await loadPlanned(new AbortController().signal)
  globalThis.document = {
    createElement(tag) {
      tags.push(tag)
      return Object.seal({className:'',append(){},set textContent(value){text.push(value)}})
    },
  }
  t.after(()=>{delete globalThis.document})
  proposalPopup(items)
  assert.equal(text.filter(v=>v.includes(payload)).length,2)
  assert(text.includes('Hubungan dengan stasiun aktif belum dikonfirmasi.'))
  assert.doesNotMatch(text.join(' '), /source_type|simpul_aktif|indicative_pdf/)
  proposalPopup(read('/data/jutpi3.geojson').features.filter(f => f.properties.key === 'L-44'))
  assert(text.includes('Usulan perpanjangan jalur dari Tanjung Priok (L43).'))
  assert.doesNotMatch(text.join(' '), /L-44 Lanjutan L43/)
  assert(!tags.includes('img'))
})

test('Mengaktifkan jaringan saat fokus tol mengembalikan pilihan tersimpan', async () => {
  const {changePlan} = await import('../src/lib/planned.ts')
  const initial = {tier1:true,tier2:false,tier3:false,partial:false,modes}
  const saved = {...initial,tier1:false,tier3:true,partial:true,modes:{...modes,krl:false}}
  const restored = changePlan(true,saved,initial)
  assert.equal(restored.focus,false)
  assert.equal(restored.planned,saved)
  assert.deepEqual(changePlan(true,null,initial),{focus:false,planned:initial})
  assert.deepEqual(changePlan(false,saved,null),{focus:false,planned:null})
  assert.deepEqual(changePlan(false,saved,initial),{focus:false,planned:initial})
})
