import test from 'node:test'
import assert from 'node:assert/strict'
import { LEVELS, POINTS, Round, calibrate, lipMove, lipShape } from '../public/judge.js'

const face = (open = 4, scale = 1) => {
  const p = { 33: [100, 100], 263: [200, 100], 61: [120, 200], 291: [180, 200], 13: [150, 200 - open / 2], 14: [150, 200 + open / 2], 0: [150, 190 - open / 2], 17: [150, 212 + open / 2] }
  return Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v.map(n => n * scale)]))
}
const cal = calibrate(Array.from({ length: 30 }, (_, i) => lipShape(face(4 + (i % 2) * 0.5))))
const play = (round, { from = 0, to, voice, move, talking }) => {
  const caught = []
  for (let t = from; t < to; t += 33) {
    round.voice(t, voice)
    if (round.lips(t, move, talking)) caught.push(t)
  }
  return caught
}

test('lip shape ignores distance from the camera and rejects missing points', () => {
  lipShape(face(4, 2)).forEach((v, i) => assert.ok(Math.abs(v - lipShape(face(4))[i]) < 1e-9))
  assert.equal(lipShape({}), null)
  assert.equal(POINTS.length, 8)
})
test('still lips stay under the limit; open or pressed lips go over it', () => {
  assert.ok(lipMove(lipShape(face(4.5)), cal) < 1)
  assert.ok(lipMove(lipShape(face(14)), cal) > 1)
  const parted = calibrate(Array(30).fill(lipShape(face(8))))
  assert.ok(lipMove(lipShape(face(0)), parted) > 1)
})
test('calibration refuses a fidgeting player and too few frames', () => {
  assert.equal(calibrate(Array.from({ length: 30 }, (_, i) => lipShape(face(i)))), null)
  assert.equal(calibrate([lipShape(face())]), null)
})
test('speaking with still lips scores 100', () => {
  const r = new Round()
  assert.deepEqual(play(r, { to: 3000, voice: true, move: 0.3 }), [])
  assert.equal(r.score(), 100)
})
test('speaking with moving lips is caught, once per cooldown', () => {
  const r = new Round()
  const caught = play(r, { to: 1700, voice: true, move: 2 })
  assert.equal(caught.length, 2)
  assert.equal(r.score(), 0)
})
test('moving lips in silence is never caught or scored', () => {
  const r = new Round()
  assert.deepEqual(play(r, { to: 3000, voice: false, move: 3 }), [])
  assert.equal(r.score(), null)
})
test('lips pressed during the silence inside a B are still caught', () => {
  const r = new Round()
  play(r, { to: 1000, voice: true, move: 0 })
  assert.equal(play(r, { from: 1023, to: 1150, voice: false, move: 2 }).length, 1)
})
test('one noisy frame is forgiven', () => {
  const r = new Round()
  play(r, { to: 1000, voice: true, move: 0 })
  r.voice(1023, true)
  assert.equal(r.lips(1023, 3), false)
  assert.deepEqual(play(r, { from: 1056, to: 2000, voice: true, move: 0 }), [])
})
test('the SDK talking signal tips a borderline movement', () => {
  assert.equal(play(new Round(), { to: 500, voice: true, move: 0.7 }).length, 0)
  assert.equal(play(new Round(), { to: 500, voice: true, move: 0.7, talking: true }).length, 1)
})
test('the first line avoids every letter that needs the lips', () => {
  assert.doesNotMatch(LEVELS[0].line, /[bpmfvw]/i)
})
