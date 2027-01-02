import assert from 'node:assert/strict'
import test from 'node:test'
import { fadeRoute, frameRoute } from '../src/lib/routeMotion.ts'

function frames(t, reduced = false) {
  const pending = new Map()
  let id = 0
  globalThis.matchMedia = () => ({ matches: reduced })
  globalThis.requestAnimationFrame = callback => {
    pending.set(++id, callback)
    return id
  }
  globalThis.cancelAnimationFrame = key => pending.delete(key)
  t.after(() => {
    delete globalThis.matchMedia
    delete globalThis.requestAnimationFrame
    delete globalThis.cancelAnimationFrame
  })
  return now => {
    const callbacks = [...pending.values()]
    pending.clear()
    callbacks.forEach(callback => callback(now))
  }
}

test('cancelled route fades stop drawing, reduced motion draws only the final frame', t => {
  const tick = frames(t)
  t.mock.method(performance, 'now', () => 0)
  const samples = []
  const cancel = fadeRoute(value => samples.push(value))
  tick(100)
  cancel()
  tick(200)
  assert.deepEqual(samples, [0, 0.5])
  globalThis.matchMedia = () => ({ matches: true })
  fadeRoute(value => samples.push(value))
  assert.deepEqual(samples, [0, 0.5, 1])
})

test('only the latest route moves the camera after a pending Leaflet zoom', t => {
  const tick = frames(t)
  const calls = []
  const listeners = new Set()
  const map = {
    stop: () => calls.push('stop'),
    getPane: () => ({ classList: { contains: () => true } }),
    once: (_, callback) => listeners.add(callback),
    off: (_, callback) => listeners.delete(callback),
    getBounds: () => ({ pad: () => ({ intersects: () => false }) }),
    flyToBounds: (bounds, options) => calls.push([bounds, options]),
  }
  const cancel = frameRoute(map, '7C', () => ({}))
  tick(16)
  cancel()
  frameRoute(map, 'P11', () => ({ paddingBottomRight: [68, 244] }))
  tick(32)
  listeners.forEach(callback => callback())
  assert.deepEqual(calls, ['stop', 'stop', ['P11', {
    paddingBottomRight: [68, 244], maxZoom: 16, animate: true, duration: 0.65, easeLinearity: 0.35,
  }]])
})
