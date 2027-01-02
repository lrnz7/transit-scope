import assert from 'node:assert/strict'
import test from 'node:test'
import { badgeTextColor, isLightRouteColor, pickContrastTextColor } from '../src/lib/routeContrast.ts'

test('bright TJ colors need a dark edge and dark text', () => {
  for (const color of ['#FFFF6D', 'ffff6d', '#FFFFFF']) {
    assert.equal(pickContrastTextColor(color), '#0f172a')
    assert.equal(isLightRouteColor(color), true)
  }
})

test('black, medium blue and red use white text', () => {
  for (const color of ['#000000', '#2F489C', '#D62126']) {
    assert.equal(pickContrastTextColor(color), '#ffffff')
    assert.equal(isLightRouteColor(color), false)
  }
  assert.equal(badgeTextColor('#DD3393'), '#000000')
})
