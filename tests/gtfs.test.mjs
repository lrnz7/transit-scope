import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), 'transitscope-gtfs-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const input = join(dir, 'feed')
  const output = join(dir, 'output')
  cpSync('tests/fixtures/gtfs', input, { recursive: true })
  function run(source, ...args) {
    return spawnSync(
      'python3',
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
  const pack = spawnSync('python3', ['-m', 'zipfile', '-c', zip, input])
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
