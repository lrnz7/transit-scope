import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { buildRouteIndex, searchRoutes } from '../src/lib/routeSearch.ts'
import { routeIndex } from '../vite.config.ts'
import { badgeTextColor } from '../src/lib/routeContrast.ts'

test('every public route badge reaches WCAG AA for normal text', () => {
  function relative(hex) {
    const [r, g, b] = hex.slice(1).match(/../g).map(channel => parseInt(channel, 16) / 255)
      .map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05
  }
  for (const { code, color } of routeIndex) {
    const ratio = relative(color) / relative(badgeTextColor(color))
    assert.ok(Math.max(ratio, 1 / ratio) >= 4.5, code)
  }
})

test('visual routes include every scored code and all Royaltrans services', () => {
  const stops = JSON.parse(readFileSync('public/data/tj-stops.geojson')).features
  const codes = new Set(stops.flatMap(stop => stop.properties.served_routes))
  assert.equal(codes.size, 105)
  assert.equal(routeIndex.length, 143)
  assert.equal(new Set(routeIndex.map(r => r.code)).size, 143)
  assert.deepEqual(new Set(routeIndex.filter(r => r.scored).map(r => r.code)), codes)
  const premium = routeIndex.filter(r => r.royal)
  assert.equal(premium.length, 13)
  assert.ok(premium.every(r => !r.scored))
  assert.equal(searchRoutes(routeIndex, '1k')[0].category, 'nonbrt')
  assert.equal(searchRoutes(routeIndex, 's12r')[0].category, 'transjabo')
  assert.deepEqual(searchRoutes(routeIndex, ' ').map(r => r.code), ['1', '7C', 'P11', '1K'])
})

test('code first, then prefix, then name regardless of input order', () => {
  const index = [{ code: 'B', name: 'S12' }, { code: 'S12R' }, { code: 'S12' }]
  assert.deepEqual(searchRoutes(index, ' s12 ').map(r => r.code), ['S12', 'S12R', 'B'])
  assert.equal(searchRoutes(routeIndex, '1')[0].code, '1')
  assert.equal(searchRoutes(routeIndex, ' 7c ')[0].category, 'nonbrt')
  assert.equal(searchRoutes(routeIndex, 'Royaltrans').length, 13)
  assert.ok(searchRoutes(routeIndex, 'blok m').length > 0)
})

test('shared and repeated shapes yield one entry per public code', () => {
  const route = { route_id: 'internal', route_short_name: '7c', route_long_name: 'A', route_color: 'FFFF6D' }
  const other = { ...route, route_short_name: '7D' }
  const lines = [{ properties: route }, { properties: { ...route, other_routes: [other] } }]
  const entries = buildRouteIndex([{ category: 'nonbrt', lines }], new Set(['7C']))
  assert.deepEqual(entries.map(r => [r.code, r.scored]), [['7C', true], ['7D', false]])
  assert.equal(entries[0].color, '#FFFF6D')
})
