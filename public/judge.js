// Pure game rules: no camera, no DOM. Shared by the browser, the server and the tests.

// Face-mesh point numbers used by the SmartSpectra SDK.
const P = { innerTop: 13, innerBottom: 14, outerTop: 0, outerBottom: 17, left: 61, right: 291, eyeLeft: 33, eyeRight: 263 }
export const POINTS = Object.values(P)

export const LEVELS = [
  { name: 'Warm-up', line: 'Hi. I can sing, and I can dance.', tip: 'Rest your teeth together, part your lips a little and let your tongue do the work.' },
  { name: 'The letter M', line: 'He can’t act. He is my assistant.', tip: 'M needs your lips to touch. Say “ny” instead of “my”.' },
  { name: 'The letter P', line: 'Please pass the pickled peppers.', tip: 'Swap every P for a soft T: “tlease tass the tickled tetters”.' },
  { name: 'The big finish', line: 'Big brown bottle of bubbles.', tip: 'Swap every B for a D: “dig drown dottle of duddles”.' },
]

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
const median = xs => xs.toSorted((a, b) => a - b)[xs.length >> 1]

// Lip opening, lip height and mouth width, divided by eye distance so leaning in changes nothing.
export function lipShape(points) {
  if (!POINTS.every(i => points[i])) return null
  const eyes = dist(points[P.eyeLeft], points[P.eyeRight])
  if (!(eyes > 0)) return null
  return [[P.innerTop, P.innerBottom], [P.outerTop, P.outerBottom], [P.left, P.right]]
    .map(([a, b]) => dist(points[a], points[b]) / eyes)
}

const furthest = (shape, rest) => Math.max(...shape.map((v, i) => Math.abs(v - rest[i])))

// Learns one player's resting lips. Returns null when they moved too much to learn from.
// shortcut: 0.045 and 0.12 are untested guesses, retune after recording real players.
export function calibrate(shapes) {
  if (shapes.length < 15) return null
  const rest = [0, 1, 2].map(i => median(shapes.map(s => s[i])))
  const jitter = shapes.map(s => furthest(s, rest)).toSorted((a, b) => a - b)[Math.floor(shapes.length * 0.9)]
  const limit = Math.max(0.045, jitter * 1.6)
  return limit > 0.12 ? null : { rest, limit }
}

// 0 is perfectly still, 1 or more is visible to the audience.
export const lipMove = (shape, cal) => furthest(shape, cal.rest) / cal.limit

const VOICE_HOLD = 250 // B, P and M go silent for a moment while the lips are shut
const COOLDOWN = 900
const MIN_VOICE = 700

export class Round {
  voiced = 0
  still = 0
  catches = []
  #voice = []
  #last = null
  #moving = 0

  voice(t, on) {
    if (on) this.#voice.push(t)
  }

  lastVoice() {
    return this.#voice.at(-1) ?? null
  }

  // Judged at the time the frame was taken, because the SDK answers a little late.
  lips(t, move, talking = false) {
    const dt = this.#last === null ? 0 : Math.min(Math.max(t - this.#last, 0), 200)
    this.#last = t
    const moved = move >= 1 || (talking && move >= 0.6)
    this.#moving = moved ? this.#moving + 1 : 0
    if (!this.#voice.some(v => v >= t - VOICE_HOLD && v <= t + 80)) return false
    this.voiced += dt
    if (!moved) this.still += dt
    if (this.#moving < 2 || t - (this.catches.at(-1) ?? -Infinity) < COOLDOWN) return false
    this.catches.push(t)
    return true
  }

  // Null means there was not enough speech to judge.
  score() {
    if (this.voiced < MIN_VOICE) return null
    return Math.max(0, Math.round(100 * this.still / this.voiced) - 5 * this.catches.length)
  }
}
