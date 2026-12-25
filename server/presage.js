// Wraps one SmartSpectra measurement session: camera frames in, face signals out.
import { POINTS } from '../public/judge.js'
import { FrameClock } from './clock.js'

const ATTEMPTS = 10, RETRY_MS = 500

export async function openSession({ apiKey, send, sdkModule }) {
  // Loaded here so practice mode still runs on computers the SDK does not support.
  const { SmartSpectraSDK, MetricType, PixelFormat, ProcessingStatus, decodeMetrics } = sdkModule ?? await import('@smartspectra/node-sdk')
  let current, attempt = 0, closed = false, retry

  // The SDK gives its key check three seconds, which a slow connection can miss, so network failures start it again.
  function connect() {
    attempt++
    const sdk = new SmartSpectraSDK({
      apiKey,
      requestedMetrics: [MetricType.FACE_LANDMARKS, MetricType.TALKING, MetricType.PULSE_RATE],
      enableTelemetry: false,
    })
    const clock = new FrameClock()
    const link = current = { sdk, clock, accepting: false }
    let lastError

    sdk.on('processingStatus', status => {
      // The SDK only reaches kRunning once frames arrive, so they must flow while it is starting.
      link.accepting = status === ProcessingStatus.kStarting || status === ProcessingStatus.kRunning
      if (closed || link !== current) return
      if (status === ProcessingStatus.kRunning) attempt = 1
      if (status !== ProcessingStatus.kError) return send({ type: 'status', running: status === ProcessingStatus.kRunning, attempt, attempts: ATTEMPTS })
      if (!lastError?.retryable || attempt >= ATTEMPTS) return send({ type: 'error', ...lastError })
      current = null
      retry = setTimeout(async () => {
        await release(link)
        if (closed) return
        try { connect() } catch (error) { send({ type: 'error', code: error.code, message: error.message }) }
      }, RETRY_MS)
    })
    sdk.on('validationStatus', (code, _ts, hint) => send({ type: 'hint', code, hint }))
    // Most errors are passing. Only the one that puts the SDK in kError matters.
    sdk.on('error', (code, message, retryable) => {
      if (code !== lastError?.code) console.error(`Presage error ${code} on attempt ${attempt}: ${message}`)
      lastError = { code, message, retryable }
    })
    sdk.on('metrics', buf => {
      const { face, cardio } = decodeMetrics(buf)
      const talking = face?.talking?.at(-1)
      const pulse = cardio?.pulseRate?.at(-1)
      send({
        type: 'signals',
        // Only the eight points the game needs leave this process.
        faces: (face?.landmarks ?? []).map(l => ({
          t: clock.toBrowser(Number(l.timestamp)) / 1000,
          points: Object.fromEntries(POINTS.filter(i => l.value[i]).map(i => [i, [l.value[i].x, l.value[i].y]])),
        })),
        talking: talking?.detected ?? null,
        pulse: pulse?.stable ? Math.round(pulse.value) : null,
      })
    })

    sdk.useCustomInput()
    sdk.start()
  }

  async function release(link) {
    link.accepting = false
    try {
      await link.sdk.stopAsync()
      await link.sdk.destroy()
    } catch (error) {
      console.error('Could not close the session:', error.message)
    }
  }

  connect()

  return {
    frame(rgba, width, height, timestampUs) {
      if (!current?.accepting) return
      const time = current.clock.toSdk(timestampUs)
      if (time !== null) current.sdk.sendFrame(rgba, width, height, width * 4, PixelFormat.kRGBA, time)
    },
    async close() {
      closed = true
      clearTimeout(retry)
      if (current) await release(current)
    },
  }
}
