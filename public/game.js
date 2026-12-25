import { LEVELS, Round, calibrate, lipMove } from './judge.js'
import { LiveSensor, PracticeSensor } from './sensors.js'

const $ = id => document.getElementById(id)
const pick = list => list[Math.floor(Math.random() * list.length)]
const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

const ROASTS = ['Your lips just waved at row three.', 'I’m made of wood and I moved less.', 'That wasn’t me. They all saw it.', 'Subtle. Like a goldfish.', 'My jaw has a hinge. What’s your excuse?']
const PRAISE = ['Wait. Was that me?', 'I’ve never sounded better.', 'Keep this up and I’ll want a salary.', 'Nobody suspects a thing.']
const CALIBRATION_MS = 3000, MAX_LINE_MS = 14000, QUIET_MS = 1100, SDK_DELAY_MS = 600

let sensor, resting, level = 0, scores = [], round = null, recorder = null, replayUrl = null
let voiceLimit = 0.015, track = [], collecting = null

function show(screen) {
  document.body.dataset.screen = screen
  const button = document.querySelector(`[data-on=${screen}] button`)
  button?.focus({ preventScroll: true })
}
const say = text => { $('bubble').textContent = text }
const jaw = open => $('puppet').style.setProperty('--jaw', Math.min(1, open))
const mouthFor = loudness => loudness > voiceLimit ? 0.25 + Math.min(0.75, loudness * 7) : 0

function throwTomato() {
  const spot = 'left:' + (25 + Math.random() * 50) + '%;top:' + (25 + Math.random() * 50) + '%'
  $('tomatoes').insertAdjacentHTML('beforeend', `<svg class="tomato" style="${spot}" viewBox="0 0 100 100"><path d="M50 8c9 0 8 15 17 17s18-9 23-1-9 14-7 23 17 11 13 20-17 0-24 7 0 20-10 21-9-15-18-16-19 9-26 2 8-15 5-23-17-10-14-19 16-3 22-9 0-22 19-22z"/></svg>`)
  $('puppet').classList.add('shocked')
  setTimeout(() => $('puppet').classList.remove('shocked'), 800)
}

function crowd(mood) {
  $('audience').className = 'audience'
  void $('audience').offsetWidth // restarts the animation
  $('audience').className = `audience ${mood}`
  const audio = new AudioContext(), length = 1.6, rate = audio.sampleRate
  const buffer = audio.createBuffer(1, length * rate, rate), out = buffer.getChannelData(0)
  if (mood === 'cheer') {
    for (let clap = 0; clap < 170; clap++) {
      const start = Math.floor(Math.random() * (length - 0.05) * rate)
      for (let i = 0; i < 0.02 * rate; i++) out[start + i] += (Math.random() * 2 - 1) * 0.16 * Math.exp(-i / (0.004 * rate))
    }
  } else {
    for (const pitch of [98, 104, 111, 123, 131]) for (let i = 0; i < out.length; i++) {
      const s = i / rate
      out[i] += 0.05 * Math.sin(Math.PI * s / length) * (((s * pitch * (1 - 0.07 * s)) % 1) * 2 - 1)
    }
  }
  const source = audio.createBufferSource(), soften = audio.createBiquadFilter()
  soften.frequency.value = mood === 'cheer' ? 6000 : 480
  source.buffer = buffer
  source.connect(soften).connect(audio.destination)
  source.onended = () => audio.close()
  source.start()
}

async function begin(Kind) {
  $('begin').disabled = $('practice').disabled = true
  sensor = new Kind()
  $('practiceFlag').hidden = !sensor.practice
  sensor.addEventListener('voice', onVoice)
  sensor.addEventListener('lips', onLips)
  sensor.addEventListener('pulse', ({ detail }) => { $('pulse').textContent = `Pulse ${detail}` })
  sensor.addEventListener('hint', ({ detail }) => { $('hint').textContent = detail })
  sensor.addEventListener('problem', ({ detail }) => problem(detail))
  try {
    await sensor.start($('camera'))
  } catch (error) {
    return problem(error.name === 'NotAllowedError' ? 'Your browser is blocking the camera or microphone. Allow both for this page, then reload.'
      : error.name === 'NotFoundError' ? 'No camera or microphone was found. Plug one in, then reload.' : `The camera didn’t start: ${error.message}`)
  }
  $('noCamera').textContent = sensor.practice ? 'Hold S to speak. Hold L to move your lips.' : ''
  learnFace()
}

function problem(text) {
  round = collecting = null
  sensor?.stop()
  clearReplay()
  $('problemText').textContent = text
  show('problem')
}

function learnFace() {
  collecting = { shapes: [], levels: [], since: null }
  $('calibration').value = 0
  show('calibrate')
}

function onVoice({ detail: { t, level: loudness } }) {
  collecting?.levels.push(loudness)
  if (!round) return
  round.voice(t, loudness > voiceLimit)
  track.push({ t, open: mouthFor(loudness) })
  jaw(mouthFor(loudness))
}

function onLips({ detail: { t, shape, talking } }) {
  if (collecting) return learn(t, shape)
  if (!round) return
  const move = lipMove(shape, resting)
  $('lipBar').style.setProperty('--lips', Math.min(1, move / 1.5))
  $('lipBar').classList.toggle('over', move >= 1)
  if (round.lips(t, move, talking)) { throwTomato(); say(pick(ROASTS)) }
}

function learn(t, shape) {
  collecting.since ??= t
  collecting.shapes.push(shape)
  $('calibration').value = (t - collecting.since) / CALIBRATION_MS
  if (t - collecting.since < CALIBRATION_MS) return
  const { shapes, levels } = collecting
  collecting = null
  resting = calibrate(shapes)
  if (!resting) { say('You’re wriggling. Again, and hold still.'); return learnFace() }
  const room = levels.toSorted((a, b) => a - b)[Math.floor(levels.length * 0.8)] ?? 0
  voiceLimit = Math.max(0.012, room * 3)
  say('Good face. Very wooden.')
  prepare()
}

function prepare() {
  const { name, line, tip } = LEVELS[level]
  $('tomatoes').replaceChildren()
  $('levelName').textContent = name
  $('tip').textContent = tip
  for (const element of document.querySelectorAll('[data-line]')) {
    element.replaceChildren(...line.split(/([bpm])/i).map(part => {
      if (!/^[bpm]$/i.test(part)) return part
      return Object.assign(document.createElement('mark'), { textContent: part })
    }))
  }
  show('ready')
}

function clearReplay() {
  if (replayUrl) URL.revokeObjectURL(replayUrl)
  replayUrl = null
}

function record() {
  clearReplay()
  recorder = null
  if (!sensor.stream) return
  const chunks = [], current = recorder = new MediaRecorder(sensor.stream)
  current.ondataavailable = ({ data }) => chunks.push(data)
  current.saved = new Promise(resolve => { current.onstop = () => { replayUrl = URL.createObjectURL(new Blob(chunks, { type: current.mimeType })); resolve() } })
  current.start()
}

async function perform() {
  $('tomatoes').replaceChildren()
  $('lipBar').style.setProperty('--lips', 0)
  say('Go on. I’m listening.')
  record()
  track = []
  const current = round = new Round()
  current.from = performance.now()
  show('perform')
  while (round === current && !current.done) {
    await wait(100)
    const now = performance.now(), last = current.lastVoice()
    if (now - current.from > MAX_LINE_MS || (last !== null && last - current.from > 1000 && now - last > QUIET_MS)) current.done = true
  }
  if (round !== current) return
  await wait(SDK_DELAY_MS) // lets the last camera frames come back
  if (round !== current) return
  round = null
  jaw(0)
  recorder?.stop()
  await recorder?.saved
  judge(current)
}

function judge(finished) {
  const score = finished.score(), catches = finished.catches.length
  $('replay').hidden = !replayUrl
  $('again').hidden = score === null
  $('next').textContent = score === null ? 'Try again' : level + 1 < LEVELS.length ? 'Next line' : 'Finish the show'
  $('next').onclick = () => {
    if (score === null) return prepare()
    scores[level] = score
    level += 1
    level < LEVELS.length ? prepare() : finale()
  }
  $('replay').onclick = () => replay(finished)
  if (score === null) {
    $('verdict').textContent = 'We didn’t catch that'
    $('detail').textContent = 'Speak up, and stay in view of the camera while you talk.'
    say('Was that the whole show?')
  } else {
    const good = score >= 60
    $('verdict').textContent = `${score} out of 100`
    $('detail').textContent = catches === 0 ? 'Nobody saw your lips move.' : `The audience caught your lips moving ${catches === 1 ? 'once' : `${catches} times`}.`
    say(pick(good ? PRAISE : ROASTS))
    crowd(good ? 'cheer' : 'boo')
  }
  show('result')
}

// Plays the round back faster without pitch correction, which is what makes the voice sound like a puppet.
async function replay(finished) {
  const video = $('camera'), live = video.srcObject
  const buttons = document.querySelectorAll('[data-on=result] button')
  buttons.forEach(button => { button.disabled = true })
  $('tomatoes').replaceChildren()
  say('And now, how it should sound.')
  Object.assign(video, { srcObject: null, src: replayUrl, muted: false, preservesPitch: false, playbackRate: 1.35 })
  let caught = 0, at = 0, playing = true
  const follow = () => {
    if (!playing) return
    const t = finished.from + video.currentTime * 1000
    while (track[at + 1]?.t <= t) at++
    jaw(track[at]?.open ?? 0)
    while (finished.catches[caught] <= t) { throwTomato(); caught++ }
    requestAnimationFrame(follow)
  }
  try {
    const ended = new Promise((resolve, reject) => { video.onended = resolve; video.onerror = reject })
    await video.play()
    video.playbackRate = 1.35
    follow()
    await ended
  } catch {
    say('The replay wouldn’t play. The score still counts.')
  }
  playing = false
  jaw(0)
  video.onended = video.onerror = null
  video.removeAttribute('src')
  Object.assign(video, { srcObject: live, muted: true, playbackRate: 1 })
  buttons.forEach(button => { button.disabled = false })
  if (sensor.stopped) return
  await video.play()
}

function finale() {
  clearReplay()
  $('tomatoes').replaceChildren()
  const average = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
  $('finalTitle').textContent = average >= 85 ? 'You’re the real dummy. That’s a compliment.' : average >= 60 ? 'Gus will work with you again' : 'Gus is looking for a new partner'
  $('finalDetail').textContent = `You averaged ${average} out of 100. ${LEVELS.map((l, i) => `${l.name}: ${scores[i]}`).join(', ')}.`
  say(average >= 60 ? 'Same time tomorrow?' : 'I do my own stunts from now on.')
  crowd(average >= 60 ? 'cheer' : 'boo')
  show('finale')
}

$('begin').onclick = () => begin(LiveSensor)
$('practice').onclick = () => begin(PracticeSensor)
$('perform').onclick = perform
$('finishLine').onclick = () => { if (round) round.done = true }
$('again').onclick = prepare
$('restart').onclick = () => { level = 0; scores = []; learnFace() }
addEventListener('pagehide', () => sensor?.stop())
$('audience').innerHTML = Array.from({ length: 11 }, (_, n) => `<i style="--n:${n}"></i>`).join('')
