import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

const pythonCmd = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3')

function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), 'transitscope-gtfs-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const input = join(dir, 'feed')
  const output = join(dir, 'output')
  cpSync('tests/fixtures/gtfs', input, { recursive: true })
  function run(source, ...args) {
    return spawnSync(
      pythonCmd,
      ['scripts/gtfs_to_geojson.py', source, '--output', output, ...args],
      { encoding: 'utf8' },
    )
  }
  function read(name) {
    const data = JSON.parse(readFileSync(join(output, 'bus-' + name + '.geojson'), 'utf8'))
    assert.equal(data.type, 'FeatureCollection')
    return data.features
  }
  return { dir, input, output, run, read }
}

test('GTFS folder: urutan numerik, shape unik dan halte dua rute', (t) => {
  const { input, run, read } = setup(t)
  const result = run(input)
  assert.equal(result.status, 0, result.stderr)
  const routes = read('routes')
  assert.equal(routes.length, 2)
  assert.deepEqual(routes[0].geometry, {
    type: 'LineString',
    coordinates: [
      [106.81, -6.21],
      [106.83, -6.2],
    ],
  })
  assert.deepEqual(routes[0].properties, {
    route_id: 'test-a',
    route_short_name: '1',
    route_long_name: 'Terminal A, Terminal B',
    route_color: '007788',
    shape_id: 's1',
    other_routes: [],
  })
  const stops = read('stops')
  assert.equal(stops.length, 3)
  assert.deepEqual(stops[1].geometry, { type: 'Point', coordinates: [106.83, -6.2] })
  assert.deepEqual(stops[1].properties, {
    stop_id: 'b',
    stop_name: 'Halte Uji B',
    route_ids: ['test-a', 'test-b'],
  })
})

test('GTFS ZIP dengan subfolder: filter nomor publik dan ID internal', (t) => {
  const { dir, input, run, read } = setup(t)
  const zip = join(dir, 'feed.zip')
  const pack = spawnSync(pythonCmd, ['-m', 'zipfile', '-c', zip, input])
  assert.equal(pack.status, 0, pack.stderr.toString())
  for (const filter of ['D11', 'test-b', 'D11, K1']) {
    const result = run(zip, '--routes', filter)
    assert.equal(result.status, 0, result.stderr)
    assert.deepEqual(
      read('routes').map((f) => f.properties.shape_id),
      ['s2'],
    )
    assert.deepEqual(
      read('stops').map((f) => f.properties.stop_id),
      ['b', 'c'],
    )
    assert.deepEqual(read('stops')[0].properties.route_ids, ['test-b'])
  }
})

test('GTFS tanpa stop_times tidak menebak relasi halte', (t) => {
  const { input, run, read } = setup(t)
  rmSync(join(input, 'stop_times.txt'))
  assert.equal(run(input).status, 0)
  assert.equal(read('stops').length, 3)
  assert(read('stops').every((s) => !s.properties.route_ids.length))
  assert.equal(run(input, '--routes', '1').status, 0)
  assert.equal(read('routes').length, 1)
  assert.deepEqual(read('stops'), [])
})

test('GTFS menolak titik nol dan outlier sebelum menulis GeoJSON', (t) => {
  const { input, run, output } = setup(t)
  for (const [file, pair] of [
    ['shapes.txt', '0,0'],
    ['stops.txt', '-6.21,110'],
  ]) {
    const path = join(input, file)
    const original = readFileSync(path, 'utf8')
    writeFileSync(path, original.replace('-6.21,106.81', pair))
    const result = run(input)
    assert.notEqual(result.status, 0)
    assert.match(result.stderr, /di luar Jabodetabek/)
    assert(!existsSync(output))
    writeFileSync(path, original)
  }
})

test('Dua rute pada satu shape tetap menghasilkan satu garis', (t) => {
  const { input, run, read } = setup(t)
  const trips = join(input, 'trips.txt')
  writeFileSync(trips, readFileSync(trips, 'utf8').replace('t3,s2', 't3,s1'))
  const result = run(input, '--routes', '1,D11')
  assert.equal(result.status, 0, result.stderr)
  const lines = read('routes')
  assert.equal(lines.length, 1)
  assert.equal(lines[0].properties.route_id, 'test-a')
  assert.equal(lines[0].properties.other_routes[0].route_id, 'test-b')
})

test('Split memisahkan halte bersama, melewati JAK dan membulatkan garis serta titik', (t) => {
  const { input, run, read } = setup(t)
  function edit(name, change) {
    const file = join(input, name + '.txt')
    writeFileSync(file, change(readFileSync(file, 'utf8')))
  }
  for (const file of ['shapes', 'stops']) {
    edit(file, (s) => s.replace('-6.21,106.81', '-6.2100067,106.8100049'))
  }
  edit('routes', (s) => s + 'micro,JAK10,Uji,\nJAK20,2,Uji,\nbranch,1A,Uji,\n')
  edit('trips', (s) => s + 'micro,tm,s1\nJAK20,tn,s2\nbranch,tb,s1\n')
  edit('stop_times', (s) => s + 'tm,c,1\ntn,a,1\ntb,b,1\n')
  const result = run(input, '--split-categories')
  assert.equal(result.status, 0, result.stderr)
  for (const [key, id, stops] of [
    ['brt', 'test-a', ['a', 'b']],
    ['nonbrt', 'branch', ['b']],
    ['transjabo', 'test-b', ['b', 'c']],
  ]) {
    const lines = read(key + '-routes')
    assert.equal(lines.length, 1)
    assert.equal(lines[0].properties.route_id, id)
    assert.deepEqual(lines[0].properties.other_routes, [])
    const points = read(key + '-stops')
    assert.deepEqual(
      points.map((p) => p.properties.stop_id),
      stops,
    )
    for (const point of points) assert.deepEqual(point.properties.route_ids, [id])
  }
  const xy = [106.81, -6.21001]
  assert.deepEqual(read('brt-routes')[0].geometry.coordinates[0], xy)
  assert.deepEqual(read('nonbrt-routes')[0].geometry.coordinates[0], xy)
  assert.deepEqual(read('brt-stops')[0].geometry.coordinates, xy)
  assert.equal(run(input, '--routes', 'JAK10,JAK20').status, 2)
  assert.equal(run(input, '--split-categories', '--routes', 'D11').status, 0)
  assert.deepEqual(read('brt-routes'), [])
  assert.equal(read('transjabo-routes').length, 1)
})

test('Split memeriksa bbox sebelum pembulatan', (t) => {
  const { input, run } = setup(t)
  const file = join(input, 'stops.txt')
  writeFileSync(file, readFileSync(file, 'utf8').replace('106.81', '106.199999'))
  const result = run(input, '--split-categories')
  assert.match(result.stderr, /di luar Jabodetabek/)
})

test('Split mencakup koridor 14 dan semua awalan Transjabodetabek', (t) => {
  const { input, run, read } = setup(t)
  const codes = ['14', '15', 'B1', 'S1', 'T1', 'P1', 'K1']
  for (const [file, row] of [
    ['routes', (code) => code + ',,Uji,'],
    ['trips', (code) => code + ',trip-' + code + ',s1'],
  ]) {
    const path = join(input, file + '.txt')
    writeFileSync(path, readFileSync(path, 'utf8') + codes.map(row).join('\n') + '\n')
  }
  const result = run(input, '--split-categories')
  assert.equal(result.status, 0, result.stderr)
  function ids(key) {
    return read(key + '-routes')
      .flatMap(({ properties: p }) => [p, ...p.other_routes])
      .map((r) => r.route_id)
      .sort()
  }
  assert.deepEqual(ids('brt'), ['14', 'test-a'])
  assert.deepEqual(ids('nonbrt'), ['15', 'K1'])
  assert.deepEqual(ids('transjabo'), ['B1', 'P1', 'S1', 'T1', 'test-b'])
})

test('ID GTFS lama tetap menghubungkan trip, lintasan dan halte ke kode Non-BRT baru', (t) => {
  const { input, run, read } = setup(t)
  writeFileSync(join(input, 'routes.txt'),
    'route_id,route_short_name,route_long_name,route_color\nD21,D21,UI,FFFF6D\nP11,P11,Bogor,ffff6d\n')
  writeFileSync(join(input, 'trips.txt'), 'route_id,trip_id,shape_id\nD21,t1,D21-R01_shp\nP11,t3,s2\n')
  const shapes = join(input, 'shapes.txt')
  writeFileSync(shapes, readFileSync(shapes, 'utf8').replace(/^s1,/gm, 'D21-R01_shp,'))
  const result = run(input, '--split-categories', '--routes', '8P,P11')
  assert.equal(result.status, 0, result.stderr)
  assert.deepEqual(read('nonbrt-routes')[0].properties, {
    route_id: '8P', route_short_name: '8P', route_long_name: 'UI', route_color: 'FFFF6D',
    shape_id: '8P-R01_shp', other_routes: [],
  })
  for (const [key, code, ids] of [['nonbrt', '8P', ['a', 'b']], ['transjabo', 'P11', ['b', 'c']]]) {
    const stops = read(key + '-stops').map(f => f.properties)
    assert.deepEqual(stops.map(p => p.stop_id), ids)
    for (const stop of stops) assert.deepEqual(stop.route_ids, [code])
  }
})
