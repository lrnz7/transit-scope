import test from 'node:test'
import assert from 'node:assert/strict'
import { cooldownKey, dismissed, hasAction, installPlatform, rememberDismissal } from '../src/lib/installPrompt.ts'

const safari = 'iPhone AppleWebKit Version/17.0 Mobile Safari/604.1'

test('only a scored land pin, comparison or successful save qualifies', () => {
  for (const status of [undefined, 'island', 'outside', 'water'])
    assert.equal(hasAction(false, false, status), false)
  for (const status of ['covered', 'distant_land'])
    assert.ok(hasAction(false, false, status))
  assert.ok(hasAction(true, false))
  assert.ok(hasAction(false, true))
})

test('standalone wins over both platform offers', () => {
  assert.equal(installPlatform('Chrome', 0, true, true), null)
  assert.equal(installPlatform(safari, 5, false, false, true), null)
})

test('requires a native event or Safari on iOS including desktop-mode iPad', () => {
  assert.equal(installPlatform('Chrome', 0, true, false), 'chromium')
  for (const ua of ['Chrome', 'Firefox', safari.replace('Version', 'CriOS'), 'Macintosh Version/17 Safari/605'])
    assert.equal(installPlatform(ua, 0, false, false), null)
  for (const device of ['iPad', 'Macintosh', 'iPhone'])
    assert.equal(installPlatform(safari.replace('iPhone', device), 5, false, false), 'ios')
})

test('cooldown expires at exactly 30 days', () => {
  const values = new Map()
  const host = { localStorage: { getItem: k => values.get(k), setItem: (k, v) => values.set(k, v) } }
  const now = Date.now()
  const end = now + 30 * 86400000
  rememberDismissal(host, now)
  assert.equal(values.get(cooldownKey), String(now))
  assert.ok(dismissed(host, end - 1))
  assert.equal(dismissed(host, end), false)
  values.set(cooldownKey, 'invalid')
  assert.equal(dismissed(host, now), false)
})

test('blocked storage does not throw on read or dismissal', () => {
  const host = { get localStorage() { throw new Error('blocked') } }
  assert.equal(dismissed(host), false)
  rememberDismissal(host)
})
