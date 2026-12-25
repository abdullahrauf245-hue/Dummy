import test from 'node:test'
import assert from 'node:assert/strict'
import { FrameClock } from '../server/clock.js'

test('closes gaps for the SDK and restores the real time afterwards', () => {
  const clock = new FrameClock(), times = [1_000, 34_000, 3_000_000, 3_033_000, 9_000_000]
  const sent = times.map(t => clock.toSdk(t))
  for (let i = 1; i < sent.length; i++) assert.ok(sent[i] > sent[i - 1] && sent[i] - sent[i - 1] <= 150_000)
  assert.deepEqual(sent.map(t => clock.toBrowser(t)), times)
})

test('drops frames that go back in time', () => {
  const clock = new FrameClock()
  clock.toSdk(50_000)
  assert.equal(clock.toSdk(50_000), null)
  assert.equal(clock.toSdk(40_000), null)
})
