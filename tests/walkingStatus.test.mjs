import { test } from 'node:test'
import assert from 'node:assert/strict'
import { walkingStatus } from '../src/lib/walkingStatus.ts'

const outer = { snapMeters: 150, reachableNodes: 250, areaM2: 400_000, fallbackSnap: false }
const status = (input, patch) => walkingStatus({ state: 'ready', meters: 100, ...input, outer: { ...outer, ...patch } })

test('Pemuatan dan kegagalan mendahului kualitas, akses dan cakupan', () => {
  for (const state of ['loading', 'error']) {
    assert.equal(status({ state, radius: 400 }, { reachableNodes: 3 }).kind, state)
  }
  for (const patch of [{ snapMeters: 150.01 }, { reachableNodes: 249 }, { areaM2: 399999 }]) {
    assert.equal(status({}, patch).kind, 'limited')
    assert.equal(status({ radius: 400 }, patch).kind, 'limited')
  }
  const halim = status({}, { fallbackSnap: true, snapMeters: 149.22, reachableNodes: 152 })
  assert.equal(halim.kind, 'limited')
  assert.match(halim.fallback, /149 m/)
})

test('Celah akses memerlukan pin dekat dan titik stasiun di luar zona', () => {
  assert.equal(status({ meters: 178 }).kind, 'gap')
  assert.equal(status({ meters: 179 }).kind, 'detour')
  assert.equal(status({ stationRadius: 400 }).kind, 'detour')
  assert.equal(status({ radius: 400 }).kind, 'covered')
  assert.equal(status({ meters: 0, radius: 400 }).warning, undefined)
  assert.match(status({ meters: 400, radius: 800 }).warning, /memutar/)
})

test('Batas dekat 800 m dan pin jauh tanpa peringatan kualitas', () => {
  assert.equal(status({ meters: 800 }).kind, 'detour')
  for (const meters of [801, 1200, 1201, 3500]) {
    const result = status({ meters })
    assert.equal(result.kind, 'outside')
    assert.equal(result.warning, undefined)
    assert.doesNotMatch(result.summary, /terbatas|memutar/)
  }
})
