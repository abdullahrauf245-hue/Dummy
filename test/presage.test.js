import test from 'node:test'
import assert from 'node:assert/strict'
import { openSession } from '../server/presage.js'

// Stands in for the SDK: each new instance plays the next outcome from the list.
function fakeSdk(outcomes) {
  const made = []
  class SmartSpectraSDK {
    on(event, callback) { (this.handlers ??= {})[event] = callback; return this }
    useCustomInput() {}
    start() {
      made.push(this)
      const outcome = outcomes[made.length - 1]
      setImmediate(() => {
        this.handlers.processingStatus(2)
        if (outcome === 'ok') return this.handlers.processingStatus(3)
        this.handlers.error(outcome === 'offline' ? 5 : 2, outcome, outcome === 'offline')
        this.handlers.processingStatus(5)
      })
    }
    async stopAsync() {}
    async destroy() { this.destroyed = true }
  }
  return { made, module: { SmartSpectraSDK, MetricType: {}, PixelFormat: {}, ProcessingStatus: { kStarting: 2, kRunning: 3, kError: 5 }, decodeMetrics() {} } }
}

async function run(outcomes, until) {
  const { made, module } = fakeSdk(outcomes), sent = []
  const session = await openSession({ apiKey: 'test', sdkModule: module, send: m => sent.push(m) })
  for (let i = 0; i < 100 && !sent.some(until); i++) await new Promise(r => setTimeout(r, 30))
  await session.close()
  return { made, sent }
}

test('tries again after a network failure and closes the failed attempt', async () => {
  const { made, sent } = await run(['offline', 'offline', 'ok'], m => m.running)
  assert.equal(made.length, 3)
  assert.ok(made.every(sdk => sdk.destroyed))
  assert.ok(sent.at(-1).running)
  assert.ok(!sent.some(m => m.type === 'error'))
})

test('stops at once when the key is refused', async () => {
  const { made, sent } = await run(['refused', 'ok'], m => m.type === 'error')
  assert.equal(made.length, 1)
  assert.equal(sent.at(-1).code, 2)
})
