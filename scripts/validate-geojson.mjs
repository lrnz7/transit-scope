import { strict as assert } from 'node:assert'
import { pathToFileURL } from 'node:url'
import manifest from './dataset-manifest.json' with { type: 'json' }
import { loadDatasets, validateWarnings } from './validate-manifest.mjs'

const text = (v) => typeof v === 'string' && v.trim().length > 0
const list = (v) => Array.isArray(v) && v.length && v.every(text) && new Set(v).size === v.length
const same = (a, b) => a[0] === b[0] && a[1] === b[1]

const [south, west, north, east] = manifest.find(entry => entry.id === 'arterial-roads').bbox
const arterialBounds = [south - 0.08, west - 0.08, north + 0.08, east + 0.08]

function coordinate(pair, id, [s, w, n, e] = [-6.95, 106.2, -5.85, 107.35]) {
  assert(
    Array.isArray(pair) &&
      pair.length === 2 &&
      pair.every(Number.isFinite) &&
      pair[0] >= w && pair[0] <= e &&
      pair[1] >= s && pair[1] <= n,
    id + ' perlu [lon, lat] di Jabodetabek hingga Rangkasbitung, ditemukan ' + JSON.stringify(pair),
  )
}

function index(collection, type, planned = false) {
  assert(
    collection?.type === 'FeatureCollection' &&
      Array.isArray(collection.features) &&
      collection.features.length,
    type + ' perlu FeatureCollection berisi data',
  )
  const records = new Map()
  for (const feature of collection.features) {
    const p = feature?.properties
    assert(feature?.type === 'Feature' && feature.geometry?.type === type, 'Geometri harus ' + type)
    assert(text(p?.id) && text(p.name), type + ' perlu id dan name')
    assert(!records.has(p.id), 'ID duplikat ' + p.id)
    records.set(p.id, feature)
    const coords = feature.geometry.coordinates
    if (planned) {
      assert.equal(p.status, 'planned')
      assert.equal(p.source, 'JUTPI Phase-3 / FDTJ (2025)')
      assert.equal(p.disclaimer, 'Usulan indikatif — koordinat belum final, bukan trase resmi')
    } else {
      assert.notEqual(p.status, 'planned', 'Usulan masuk jaringan aktif ' + p.id)
    }
    if (type === 'Point') {
      coordinate(coords, p.id)
      if (planned) {
        assert(list(p.corridors), 'Koridor titik rencana ' + p.id)
        continue
      }
      assert(
        text(p.city) &&
          text(p.region) &&
          typeof p.is_hub === 'boolean' &&
          list(p.modes) &&
          list(p.corridors) &&
          p.neighbors &&
          typeof p.neighbors === 'object' &&
          !Array.isArray(p.neighbors),
        'Properti stasiun tidak lengkap di ' + p.id,
      )
      assert.deepEqual(new Set(Object.keys(p.neighbors)), new Set(p.corridors), 'Tetangga ' + p.id)
    } else {
      assert(
        text(p.mode) && (planned || (list(p.stations) && p.stations.length >= 2)),
        'Properti jalur ' + p.id,
      )
      assert(Array.isArray(coords) && coords.length >= 2, 'Garis terlalu pendek ' + p.id)
      for (const pair of coords) coordinate(pair, p.id)
    }
  }
  return records
}

export function validate(points, paths) {
  const stations = index(points, 'Point')
  const lines = index(paths, 'LineString')
  for (const [id, line] of lines) {
    const ids = line.properties.stations
    const coords = line.geometry.coordinates
    let cursor = 0
    for (const [i, key] of ids.entries()) {
      const station = stations.get(key)
      assert(
        station?.properties.corridors.includes(id),
        'Referensi tidak cocok ' + key + ' / ' + id,
      )
      const point = station.geometry.coordinates
      while (cursor < coords.length && !same(coords[cursor], point)) cursor++
      assert(
        cursor < coords.length &&
          (i !== 0 || cursor === 0) &&
          (i !== ids.length - 1 || cursor === coords.length - 1),
        'Urutan titik ' + key + ' / ' + id,
      )
      cursor++
      assert.deepEqual(
        station.properties.neighbors[id],
        {
          prev: ids[i - 1] ?? null,
          next: ids[i + 1] ?? null,
        },
        'Tetangga tidak cocok ' + key + ' / ' + id,
      )
    }
  }
  for (const [id, { properties: p }] of stations) {
    const modes = p.corridors.map((key) => {
      const line = lines.get(key)?.properties
      assert(line?.stations.includes(id), 'Koridor tidak cocok ' + key + ' / ' + id)
      return line.mode
    })
    assert.deepEqual(new Set(modes), new Set(p.modes), 'Moda tidak cocok ' + id)
  }
  return { stations: stations.size, lines: lines.size }
}

export function validatePlanned(points, paths) {
  const stations = index(points, 'Point', true)
  const lines = index(paths, 'LineString', true)
  for (const [id, station] of stations) {
    for (const key of station.properties.corridors) {
      const coords = lines.get(key)?.geometry.coordinates
      assert(
        coords?.some((xy) => same(xy, station.geometry.coordinates)),
        id + ' di luar ' + key,
      )
    }
  }
  return { stations: stations.size, lines: lines.size }
}

export function validateRoads(collection, name) {
  const gates = name === 'toll-gates'
  const main = name === 'toll-roads'
  const future = name === 'toll-roads-planned'
  const corridor = main || name === 'toll-road-links' || future
  const source = future && manifest.find(entry => entry.id === name)
  assert(
    collection?.type === 'FeatureCollection' &&
      Array.isArray(collection.features) &&
      collection.features.length,
    name + ' perlu FeatureCollection berisi data',
  )
  const ids = new Set()
  for (const feature of collection.features) {
    const p = feature?.properties
    if (corridor) {
      const coords = feature.geometry?.coordinates
      assert(feature.type === 'Feature' && feature.geometry?.type === 'LineString' &&
        Array.isArray(coords) && coords.length >= 2, name + ' perlu LineString')
      if (future) {
        assert(['construction', 'proposed'].includes(p?.status) &&
          p.verification_status === source.verification_status && p.osm_source_date === source.snapshot &&
          (!('check_date' in p) || /^\d{4}-\d{2}-\d{2}$/.test(p.check_date)), name + ' status atau tanggal')
      } else assert(p?.layer_role === (main ? 'main' : 'link') &&
        p.highway === (main ? 'motorway' : 'motorway_link') &&
        (main ? p.status === 'aktif' : !('status' in p)), name + ' atribut ruas')
      assert([p.name, p.ref].every(v => v === null || text(v)) &&
        Object.keys(p).length === (future ? 5 + Number('check_date' in p) : main ? 5 : 4), name + ' atribut tidak valid')
      for (const point of coords) coordinate(point, name, future ? [-6.95, 106.2, -5.85, 107.4] : undefined)
      assert(coords.some(point => !same(point, coords[0])), name + ' garis degenerat')
      const key = [JSON.stringify(coords), JSON.stringify([...coords].reverse())].sort()[0]
      assert(!ids.has(key), name + ' garis duplikat')
      ids.add(key)
      continue
    }
    assert(feature?.type === 'Feature' && text(p?.id), name + ' perlu Feature dengan id')
    assert(!ids.has(p.id), 'ID duplikat ' + p.id)
    ids.add(p.id)
    const { type, coordinates } = feature.geometry ?? {}
    if (gates) {
      assert(type === 'Point' && (p.name === null || text(p.name)), p.id + ' perlu Point dan name berupa teks atau null')
      coordinate(coordinates, p.id)
    } else {
      assert(['LineString', 'MultiLineString'].includes(type), p.id + ' perlu garis')
      if (p.name != null) assert(text(p.name), p.id + ' memiliki nama tidak valid')
      const parts = type === 'LineString' ? [coordinates] : coordinates
      assert(Array.isArray(parts) && parts.length, p.id + ' perlu ruas jalan')
      for (const part of parts) {
        assert(Array.isArray(part) && part.length >= 2, p.id + ' perlu minimal dua titik')
        for (const point of part) coordinate(point, p.id, name === 'arterial-roads' ? arterialBounds : undefined)
        assert(
          part.some((point) => !same(point, part[0])),
          p.id + ' perlu titik berbeda',
        )
      }
    }
  }
  return ids.size
}

export function validateBus(routes, stops, category) {
  const shapes = new Set()
  const metadata = new Map()
  for (const { properties: p, geometry } of routes.features) {
    assert(text(p?.shape_id) && !shapes.has(p.shape_id), category + ' shape_id kosong atau duplikat')
    const id = category + '/' + p.shape_id
    shapes.add(p.shape_id)
    const coords = geometry.coordinates
    assert(geometry.type === 'LineString' && Array.isArray(coords) && coords.length >= 2, id + ' perlu garis')
    for (const pair of coords) coordinate(pair, id)
    assert(coords.some(pair => !same(pair, coords[0])), id + ' perlu titik berbeda')
    assert(Array.isArray(p.other_routes), id + ' perlu other_routes')
    const onShape = new Set()
    for (const route of [p, ...p.other_routes]) {
      assert(text(route?.route_id) && text(route.route_short_name) && text(route.route_long_name),
        id + ' perlu ID dan nama rute')
      const { route_id, route_short_name, route_long_name, route_color } = route
      assert.match(route_color, /^[0-9a-f]{6}$/i, id + ' route_color')
      assert(!onShape.has(route_id), id + ' rute duplikat ' + route_id)
      onShape.add(route_id)
      const details = [route_short_name, route_long_name, route_color]
      if (metadata.has(route_id)) {
        assert.deepEqual(metadata.get(route_id), details, id + ' metadata rute berbeda ' + route_id)
      }
      metadata.set(route_id, details)
    }
  }

  const ids = new Set()
  const unserved = new Set(metadata.keys())
  for (const { properties: p, geometry } of stops.features) {
    assert(text(p?.stop_id) && !ids.has(p.stop_id), category + ' stop_id kosong atau duplikat')
    ids.add(p.stop_id)
    const id = category + '/' + p.stop_id
    assert.equal(geometry.type, 'Point', id)
    coordinate(geometry.coordinates, id)
    assert(text(p.stop_name) && list(p.route_ids), id + ' perlu stop_name dan route_ids unik')
    for (const route of p.route_ids) {
      assert(metadata.has(route), id + ' rute tidak dikenal ' + route)
      unserved.delete(route)
    }
  }
  assert(!unserved.size, category + ' rute tanpa halte: ' + [...unserved].join(', '))
  return { shapes: shapes.size, routes: metadata.size, stops: ids.size }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const data = loadDatasets(manifest)
  console.log('Manifest valid. ' + data.size + ' dataset GeoJSON dan TopoJSON.')
  for (const category of ['brt', 'nonbrt', 'transjabo']) {
    const prefix = 'bus-' + category
    const { shapes, routes, stops } = validateBus(
      data.get(prefix + '-routes'), data.get(prefix + '-stops'), category,
    )
    console.log(`${prefix} valid. ${shapes} lintasan, ${routes} rute, ${stops} halte.`)
  }
  for (const name of ['toll-gates', 'arterial-roads', 'toll-roads', 'toll-road-links', 'toll-roads-planned']) {
    console.log(name + ' valid. ' + validateRoads(data.get(name), name) + ' fitur.')
  }
  const { stations, lines } = validate(data.get('stations'), data.get('lines'))
  const jutpi = data.get('jutpi3')
  const { buildNetwork } = await import('./jutpi3-network.mjs')
  const rebuilt = buildNetwork()
  const { knownWarnings } = manifest.find(entry => entry.id === 'jutpi3')
  validateWarnings(rebuilt.warnings, knownWarnings, 'Regenerasi JUTPI')
  assert.deepEqual(jutpi, rebuilt)
  const terminal = data.get('stations').features.find(f => f.properties.id === 'rangkasbitung')
  for (const warning of jutpi.warnings) assert.deepEqual(warning.coordinates, terminal.geometry.coordinates)
  console.log(`JUTPI 3 valid. ${jutpi.features.length} fitur, Rangkasbitung: ${knownWarnings.map(w => w.key).join(', ')}.`)
  const planned = validatePlanned(data.get('planned-stations'), data.get('planned-lines'))
  console.log('Rencana 2045 valid. ' + planned.stations + ' titik, ' + planned.lines + ' koridor.')
  console.log('GeoJSON valid. ' + stations + ' stasiun, ' + lines + ' lintasan.')
}
