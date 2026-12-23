import { buildNetwork } from './jutpi3-network.mjs'
import { existsSync, readFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { pathToFileURL } from 'node:url'

const text = (v) => typeof v === 'string' && v.trim().length > 0
const list = (v) => Array.isArray(v) && v.length && v.every(text) && new Set(v).size === v.length
const same = (a, b) => a[0] === b[0] && a[1] === b[1]

function coordinate(pair, id) {
  assert(
    Array.isArray(pair) &&
      pair.length === 2 &&
      pair.every(Number.isFinite) &&
      pair[0] >= 106.2 &&
      pair[0] <= 107.35 &&
      pair[1] >= -6.95 &&
      pair[1] <= -5.85,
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
  assert(
    collection?.type === 'FeatureCollection' &&
      Array.isArray(collection.features) &&
      collection.features.length,
    name + ' perlu FeatureCollection berisi data',
  )
  const ids = new Set()
  for (const feature of collection.features) {
    const p = feature?.properties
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
        for (const point of part) coordinate(point, p.id)
        assert(
          part.some((point) => !same(point, part[0])),
          p.id + ' perlu titik berbeda',
        )
      }
    }
  }
  return ids.size
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const read = (name) =>
    JSON.parse(
      readFileSync(new URL('../public/data/' + name + '.geojson', import.meta.url), 'utf8'),
    )
  for (const name of ['toll-gates', 'arterial-roads']) {
    if (existsSync(new URL('../public/data/' + name + '.geojson', import.meta.url))) {
      console.log(name + ' valid. ' + validateRoads(read(name), name) + ' fitur.')
    }
  }
  const { stations, lines } = validate(read('stations'), read('lines'))
  const jutpi = read('jutpi3')
  assert.deepEqual(jutpi, buildNetwork())
  assert.deepEqual(jutpi.warnings.map(w => w.key), ['LL-07','LL-06>LL-07'])
  const terminal = read('stations').features.find(f => f.properties.id === 'rangkasbitung')
  for (const warning of jutpi.warnings) assert.deepEqual(warning.coordinates,terminal.geometry.coordinates)
  console.log('JUTPI 3 valid. ' + jutpi.features.length + ' fitur, 2 peringatan di Rangkasbitung (LL-07 dan LL-06>LL-07).')
  const planned = validatePlanned(read('planned-stations'), read('planned-lines'))
  console.log('Rencana 2045 valid. ' + planned.stations + ' titik, ' + planned.lines + ' koridor.')
  console.log('GeoJSON valid. ' + stations + ' stasiun, ' + lines + ' lintasan.')
}
