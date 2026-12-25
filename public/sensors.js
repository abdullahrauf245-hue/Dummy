// Where the signals come from. Both sensors emit: voice, lips, pulse, hint, problem.
import { lipShape } from './judge.js'

const WIDTH = 640, HEIGHT = 480, HEADER = 12, MAX_WAITING = 1_500_000

class Sensor extends EventTarget {
  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })) }
}

const HINTS = {
  1: 'I can’t see your face.', 2: 'One performer at a time, please.', 3: 'Move to the middle of the frame.',
  4: 'Move a little closer or further back.', 5: 'It’s too dark. Turn a light on.', 6: 'It’s too bright. Turn away from the light.',
  7: 'Sit back so I can see your shoulders.', 10: 'The camera is still adjusting.', 11: 'The camera is running slowly. Close other apps or add light.',
  12: 'Hold still for a second.', 13: 'Too close. Lean back.', 14: 'Too far. Lean in.', 15: 'Lower your head in the frame.', 16: 'Raise your head in the frame.', 17: 'Look straight at the camera.',
}
const PROBLEMS = {
  'no-key': 'There is no Presage key yet. Add it to the .env file, then restart the game.',
  busy: 'The game is already open in another tab. Close that tab and reload this one.',
  2: 'Presage didn’t accept the key. Check it in the .env file, then restart the game.',
  4: 'Your Presage account is out of credits.', 5: 'Presage can’t be reached. Check your internet connection.',
  13: 'Your Presage plan doesn’t include these face signals.', 14: 'The camera is too slow to read your lips. Add light and close other apps.',
}

export class LiveSensor extends Sensor {
  practice = false

  async start(video) {
    this.stream = await navigator.mediaDevices.getUserMedia({
      video: { width: WIDTH, height: HEIGHT, frameRate: 30 },
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false },
    })
    video.srcObject = this.stream
    await video.play()
    this.#listen()
    this.#connect(video)
  }

  #listen() {
    this.audio = new AudioContext()
    const analyser = this.audio.createAnalyser()
    analyser.fftSize = 1024
    this.audio.createMediaStreamSource(this.stream).connect(analyser)
    const samples = new Float32Array(analyser.fftSize)
    this.timer = setInterval(() => {
      analyser.getFloatTimeDomainData(samples)
      this.emit('voice', { t: performance.now(), level: Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length) })
    }, 30)
  }

  #connect(video) {
    const socket = this.socket = new WebSocket(`ws://${location.host}`)
    let failed = false
    const fail = text => { if (!failed) { failed = true; this.emit('problem', text) } }

    socket.onmessage = ({ data }) => {
      const message = JSON.parse(data)
      if (message.type === 'status') this.emit('hint', message.running ? ''
        : message.attempt > 1 ? `Your internet is slow. Trying again, ${message.attempt} of ${message.attempts}.` : 'Getting ready. This can take up to half a minute.')
      if (message.type === 'hint') this.emit('hint', message.code === 0 ? '' : HINTS[message.code] ?? message.hint)
      if (message.type === 'error') fail(PROBLEMS[message.code] ?? `Presage stopped: ${message.message}`)
      if (message.type !== 'signals') return
      for (const { t, points } of message.faces) {
        const shape = lipShape(points)
        if (shape) this.emit('lips', { t, shape, talking: message.talking === true })
      }
      if (message.pulse) this.emit('pulse', message.pulse)
    }
    socket.onclose = () => { if (!this.stopped) fail('The game lost its connection. Check that it is still running, then reload.') }

    // Skipping a frame beats judging the player on a stale one.
    this.#readFrames(video, () => socket.readyState === WebSocket.OPEN && socket.bufferedAmount < MAX_WAITING, packet => socket.send(packet))
      .catch(error => fail(`The camera stopped: ${error.message}. Reload to try again.`))
  }

  async #readFrames(video, ready, send) {
    const wrap = (width, height) => {
      const packet = new Uint8Array(HEADER + width * height * 4), header = new DataView(packet.buffer)
      header.setFloat64(0, Math.round(performance.now() * 1000), true)
      header.setUint16(8, width, true)
      header.setUint16(10, height, true)
      return packet
    }
    if ('MediaStreamTrackProcessor' in window) {
      // Reads the camera directly. Going through a canvas waits for the 3D drawing and loses frames.
      const reader = new MediaStreamTrackProcessor({ track: this.stream.getVideoTracks()[0], maxBufferSize: 1 }).readable.getReader()
      for (;;) {
        const { value: frame, done } = await reader.read()
        if (done || this.stopped) return frame?.close()
        try {
          if (!ready()) continue
          const packet = wrap(frame.visibleRect.width, frame.visibleRect.height)
          await frame.copyTo(packet.subarray(HEADER), { format: 'RGBA' })
          send(packet)
        } finally {
          frame.close()
        }
      }
    }
    const context = new OffscreenCanvas(WIDTH, HEIGHT).getContext('2d', { willReadFrequently: true })
    this.camera = setInterval(() => {
      if (!ready()) return
      const packet = wrap(WIDTH, HEIGHT)
      context.drawImage(video, 0, 0, WIDTH, HEIGHT)
      packet.set(context.getImageData(0, 0, WIDTH, HEIGHT).data, HEADER)
      send(packet)
    }, 1000 / 30)
  }

  stop() {
    this.stopped = true
    clearInterval(this.timer)
    clearInterval(this.camera)
    this.socket?.close()
    this.audio?.close()
    this.stream?.getTracks().forEach(track => track.stop())
  }
}

// Practice mode: hold S to speak and L to move your lips. No camera, microphone or key.
export class PracticeSensor extends Sensor {
  practice = true
  #held = new Set()

  async start() {
    this.keys = event => {
      const key = event.key.toLowerCase()
      if (key !== 's' && key !== 'l') return
      event.type === 'keydown' ? this.#held.add(key) : this.#held.delete(key)
    }
    addEventListener('keydown', this.keys)
    addEventListener('keyup', this.keys)
    this.timer = setInterval(() => {
      const t = performance.now(), wave = Math.abs(Math.sin(t / 90))
      const open = this.#held.has('l') ? 8 + 12 * wave : 4
      const points = { 33: [100, 100], 263: [200, 100], 61: [120, 200], 291: [180, 200], 13: [150, 200 - open / 2], 14: [150, 200 + open / 2], 0: [150, 190 - open / 2], 17: [150, 212 + open / 2] }
      this.emit('voice', { t, level: this.#held.has('s') ? 0.05 + 0.12 * wave : 0.002 })
      this.emit('lips', { t, shape: lipShape(points), talking: this.#held.has('l') })
    }, 33)
  }

  stop() {
    clearInterval(this.timer)
    removeEventListener('keydown', this.keys)
    removeEventListener('keyup', this.keys)
  }
}
