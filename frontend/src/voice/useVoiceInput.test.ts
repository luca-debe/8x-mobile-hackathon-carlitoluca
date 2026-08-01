import { normaliseMeter } from './useVoiceInput'

/**
 * The meter is the only thing standing between an orb that reacts to a voice
 * and one that reacts to a timer, and it is pure, so it gets tested.
 */
describe('normaliseMeter', () => {
  it('reads a quiet room as silence', () => {
    expect(normaliseMeter(-60)).toBe(0)
    expect(normaliseMeter(-50)).toBe(0)
  })

  it('reads clipping as full', () => {
    expect(normaliseMeter(0)).toBe(1)
  })

  it('puts ordinary speech high enough in the range to be visible', () => {
    // Conversational speech lands around -20 dBFS. A linear map of the full
    // -160..0 range would put that at 0.875 of nothing anyone could see; this
    // scale has to keep it in the top half.
    expect(normaliseMeter(-20)).toBeGreaterThan(0.5)
    expect(normaliseMeter(-20)).toBeLessThan(0.8)
  })

  it('rises monotonically with loudness', () => {
    const steps = [-50, -40, -30, -20, -10, 0].map(normaliseMeter)
    const sorted = [...steps].sort((a, b) => a - b)
    expect(steps).toEqual(sorted)
  })

  it('treats a missing meter as silence rather than a spike', () => {
    // Metering is absent on platforms that do not implement it, and NaN shows
    // up mid-teardown. Either one interpolating into a transform is a jump.
    expect(normaliseMeter(undefined)).toBe(0)
    expect(normaliseMeter(NaN)).toBe(0)
  })

  it('never leaves 0..1, whatever the platform reports', () => {
    expect(normaliseMeter(40)).toBe(1)
    expect(normaliseMeter(-1000)).toBe(0)
  })
})
