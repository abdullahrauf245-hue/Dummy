// Wraps one SmartSpectra measurement session: camera frames in, face signals out.
import { POINTS } from '../public/judge.js'

export async function openSession({ apiKey, send }) {
  // Loaded here so practice mode still runs on computers the SDK does not support.
  const { SmartSpectraSDK, MetricType, PixelFormat, ProcessingStatus, decodeMetrics } = await import('@smartspectra/node-sdk')
  const sdk = new SmartSpectraSDK({
    apiKey,
    requestedMetrics: [MetricType.FACE_LANDMARKS, MetricType.TALKING, MetricType.PULSE_RATE],
    enableTelemetry: false,
  })
  let running = false

  sdk.on('processingStatus', status => {
    running = status === ProcessingStatus.kRunning
    send({ type: 'status', running })
  })
  sdk.on('validationStatus', (code, _ts, hint) => send({ type: 'hint', code, hint }))
  sdk.on('error', (code, message) => send({ type: 'error', code, message }))
  sdk.on('metrics', buf => {
    const { face, cardio } = decodeMetrics(buf)
    const talking = face?.talking?.at(-1)
    const pulse = cardio?.pulseRate?.at(-1)
    send({
      type: 'signals',
      // Only the eight points the game needs leave this process.
      faces: (face?.landmarks ?? []).map(l => ({
        t: Number(l.timestamp) / 1000,
        points: Object.fromEntries(POINTS.filter(i => l.value[i]).map(i => [i, [l.value[i].x, l.value[i].y]])),
      })),
      talking: talking?.detected ?? null,
      pulse: pulse?.stable ? Math.round(pulse.value) : null,
    })
  })

  sdk.useCustomInput()
  sdk.start()

  return {
    frame(rgba, width, height, timestampUs) {
      if (running) sdk.sendFrame(rgba, width, height, width * 4, PixelFormat.kRGBA, timestampUs)
    },
    async close() {
      running = false
      await sdk.stopAsync()
      await sdk.destroy()
    },
  }
}
