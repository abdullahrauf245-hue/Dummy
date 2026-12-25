// After one gap between timestamps the SDK rejects every later frame, so gaps are closed on the way in
// and added back on the way out. All times are in microseconds.
const MAX_GAP = 150_000, FRAME = 33_333

export class FrameClock {
  #last = null
  #shifts = [{ from: -Infinity, by: 0 }]

  toSdk(time) {
    const { by } = this.#shifts.at(-1)
    let sdkTime = time - by
    if (this.#last !== null) {
      if (sdkTime <= this.#last) return null
      if (sdkTime - this.#last > MAX_GAP) {
        sdkTime = this.#last + FRAME
        this.#shifts.push({ from: sdkTime, by: time - sdkTime })
      }
    }
    return this.#last = sdkTime
  }

  toBrowser(sdkTime) {
    return sdkTime + this.#shifts.findLast(shift => shift.from <= sdkTime).by
  }
}
