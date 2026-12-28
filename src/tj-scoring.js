import { spatialGrid, memoPoints } from './lib/spatial.ts'
const EARTH_M = 6371008.8
const RAD = Math.PI / 180

function haversine(lat, lon, stop) {
  const a = Math.sin((stop.lat - lat) * RAD / 2) ** 2
    + Math.cos(lat * RAD) * stop.cosLat * Math.sin((stop.lon - lon) * RAD / 2) ** 2
  return 2 * EARTH_M * Math.asin(Math.sqrt(Math.min(1, a)))
}

// Allow sub-micrometre floating point noise when a pin lies exactly on a threshold.
const within = (meters, limit) => meters <= limit + 1e-8

function sortedCodes(codes) {
  return [...codes].sort((a, b) => Number(a) - Number(b))
}

export function indexTjStops(data) {
  if (data?.type !== 'FeatureCollection' || !Array.isArray(data.features)) {
    throw new TypeError('Data halte TJ harus berupa FeatureCollection')
  }
  const clusters = new Map()
  const ids = new Set()
  for (const { geometry, properties: p } of data.features) {
    const id = p.stop_id
    const key = p.parent_station || id
    if (!id || ids.has(id) || key !== p.cluster_id) throw new Error(`ID atau klaster tidak valid: ${id}`)
    ids.add(id)
    if (p.is_boardable !== true || !p.boardable_routes.length) continue

    const [lon, lat] = geometry.coordinates
    if (geometry.type !== 'Point' || !Number.isFinite(lon) || !Number.isFinite(lat)) {
      throw new Error(`Koordinat halte tidak valid: ${id}`)
    }
    const verified = p.facility_verified_brt === true && p.facility_weight === 1
    if (!clusters.has(key)) {
      clusters.set(key, { id: key, verified, stops: [], corridors: new Set(), tiers: new Set() })
    }
    const cluster = clusters.get(key)
    if (cluster.verified !== verified) throw new Error(`Status fasilitas tidak konsisten: ${key}`)

    // Preserve platform coordinates. The closest child qualifies the whole facility
    // for corridor and transfer checks, but N and T diversity use individual stops.
    cluster.stops.push({ lon, lat, cosLat: Math.cos(lat * RAD), properties: p })
    for (const tier of p.boardable_tiers) cluster.tiers.add(tier)
    if (verified) {
      for (const code of p.brt_main_corridors) {
        if (/^([1-9]|1[0-4])$/.test(String(code))) cluster.corridors.add(String(code))
      }
    }
  }
  const grid = spatialGrid(0.01)
  const order = new Map()
  for (const cluster of clusters.values()) {
    order.set(cluster, order.size)
    for (const stop of cluster.stops) grid.add(cluster, stop.lon, stop.lat)
  }

  function search([lon, lat], options) {
    // Within 15° of the equator, a 0.02° box contains the entire 2 km disk.
    if (Math.abs(lat) <= 15 && Math.abs(lon) < 179 && (options.maxDistanceM ?? 1200) <= 2000) {
      const local = [...grid.near(lon, lat, 0.02)].sort((a, b) => order.get(a) - order.get(b))
      const result = scoreTj(local, lat, lon, options)
      if (result.nearestStops[2]?.distanceM <= 2000) return result
    }
    return scoreTj(clusters, lat, lon, options)
  }

  let previous, cached
  return {
    clusters,
    score(lat, lon, options = {}) {
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) throw new RangeError('Koordinat pin tidak valid')
      if (!cached || previous.bonusZone !== options.bonusZone ||
          previous.nonBrtWeight !== options.nonBrtWeight || previous.maxDistanceM !== options.maxDistanceM) {
        previous = { ...options }
        cached = memoPoints(point => search(point, previous))
      }
      return cached([lon, lat])
    },
  }
}

function scoreTj(clusters, lat, lon, { nonBrtWeight = 0.6, maxDistanceM = 1200, bonusZone } = {}) {
  if (!Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lon) || Math.abs(lon) > 180) {
    throw new RangeError('Koordinat pin tidak valid')
  }
  if (!Number.isFinite(nonBrtWeight) || nonBrtWeight < 0 || nonBrtWeight > 1
      || !Number.isFinite(maxDistanceM) || maxDistanceM <= 0) {
    throw new RangeError('Bobot harus 0–1 dan jarak maksimum harus positif')
  }
  const corridors = new Set()
  const nearestStops = []
  let winner = null
  let transit = null
  let hasNonBrt = false
  let hasTransjabo = false

  const point = [lon, lat]
  let checkedZone = false
  function eligibleBonus(id, meters, radius) {
    if (!within(meters, radius)) return false
    const covered = bonusZone?.(id, radius, point)
    if (covered !== undefined) checkedZone = true
    return covered !== false
  }
  for (const cluster of clusters.values()) {
    let closest = Infinity
    const weight = cluster.verified ? 1 : nonBrtWeight
    for (const stop of cluster.stops) {
      const p = stop.properties
      const distanceM = haversine(lat, lon, stop)
      closest = Math.min(closest, distanceM)
      if (!hasNonBrt && p.boardable_tiers.includes('non_brt') && eligibleBonus(cluster.id, distanceM, 800)) hasNonBrt = true
      if (!hasTransjabo && p.boardable_tiers.includes('transjabodetabek') && eligibleBonus(cluster.id, distanceM, 1000)) hasTransjabo = true

      const eligible = within(distanceM, maxDistanceM)
      const points = eligible ? 60 * Math.max(0, 1 - distanceM / maxDistanceM) * weight : 0
      const wins = eligible && (!winner || points > winner.points ||
        (points === winner.points && distanceM < winner.distanceM))
      const near = nearestStops.length < 3 || distanceM < nearestStops[2].distanceM
      if (!wins && !near) continue
      const candidate = {
        stop_id: p.stop_id, stop_name: p.stop_name, cluster_id: cluster.id,
        facility_verified_brt: cluster.verified, distanceM, weight, points,
        boardable_routes: [...p.boardable_routes], boardable_tiers: [...p.boardable_tiers],
      }
      if (wins) winner = candidate
      if (near) {
        nearestStops.push(candidate)
        nearestStops.sort((a, b) => a.distanceM - b.distanceM)
        if (nearestStops.length > 3) nearestStops.pop()
      }
    }

    if (!cluster.verified || !eligibleBonus(cluster.id, closest, 1000)) continue
    for (const code of cluster.corridors) corridors.add(code)
    if (!eligibleBonus(cluster.id, closest, 800)) continue
    const count = cluster.corridors.size
    const connects = cluster.tiers.has('non_brt') || cluster.tiers.has('transjabodetabek')
    const points = count >= 2 ? 15 : count === 1 && connects ? 8 : 0
    if (points > (transit?.points ?? 0) ||
        (points && points === transit?.points && closest < transit.distanceM)) {
      transit = {
        cluster_id: cluster.id, points, distanceM: closest,
        brt_main_corridors: sortedCodes(cluster.corridors), boardable_tiers: [...cluster.tiers].sort(),
      }
    }
  }

  const diversity = {
    brt: corridors.size >= 2 ? 15 : corridors.size === 1 ? 12 : 0,
    transjabodetabek: hasTransjabo ? 5 : 0,
    non_brt: hasNonBrt ? 5 : 0,
  }
  const distanceScore = winner?.points ?? 0
  const diversityScore = diversity.brt + diversity.transjabodetabek + diversity.non_brt
  const transitScore = transit?.points ?? 0
  return {
    estimate_mode: checkedZone ? 'hybrid' : 'euclidean',
    total: Math.min(100, Math.max(0, Math.round(distanceScore + diversityScore + transitScore))),
    distanceScore, diversityScore, transitScore,
    winner, nearestStops, diversity, brt_main_corridors: sortedCodes(corridors), transit,
  }
}
