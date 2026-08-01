import type { Session } from '@/domain/contract'
import {
  AT_RISK_THRESHOLD_SECONDS,
  TOTAL_STAKE_SECONDS,
  estimateDelta,
  projectionStatus,
  sessionStake,
  skipCost,
} from './projection'

const session = (goalContribution: number): Session =>
  ({ goalContribution }) as Session

describe('sessionStake', () => {
  it('scales with the session share of remaining goal progress', () => {
    expect(sessionStake(session(0.07))).toBe(126)
    expect(sessionStake(session(0.09))).toBe(162)
  })

  it('stays close to the hero fixture cost for the tempo run', () => {
    // The recorded resolver response prices dropping the tempo at 128s.
    // The local heuristic must land near it or the drag preview will lie.
    expect(Math.abs(sessionStake(session(0.07)) - 128)).toBeLessThanOrEqual(5)
  })

  it('costs nothing for a session that contributes nothing', () => {
    expect(sessionStake(session(0))).toBe(0)
  })
})

describe('skipCost', () => {
  it('is the full stake of the session', () => {
    expect(skipCost(session(0.08))).toBe(Math.round(0.08 * TOTAL_STAKE_SECONDS))
  })
})

describe('estimateDelta', () => {
  it('costs nothing for a valid slot', () => {
    expect(estimateDelta(session(0.07), { valid: true, violations: [] })).toBe(0)
  })

  it('charges the full stake when the session cannot happen at all', () => {
    const delta = estimateDelta(session(0.07), {
      valid: false,
      violations: ['OVERLAPS_COMMITMENT'],
    })
    expect(delta).toBe(126)
  })

  it('charges a partial cost when the session happens but under-recovered', () => {
    const delta = estimateDelta(session(0.07), {
      valid: false,
      violations: ['INSUFFICIENT_RECOVERY'],
    })
    expect(delta).toBe(44)
    expect(delta).toBeLessThan(sessionStake(session(0.07)))
  })

  it('charges half the stake for a session cut below its minimum duration', () => {
    expect(
      estimateDelta(session(0.08), { valid: false, violations: ['BELOW_MIN_DURATION'] }),
    ).toBe(72)
  })

  it('takes the worst violation rather than compounding them', () => {
    const both = estimateDelta(session(0.07), {
      valid: false,
      violations: ['INSUFFICIENT_RECOVERY', 'OVERLAPS_COMMITMENT'],
    })
    expect(both).toBe(126)
  })
})

describe('projectionStatus', () => {
  const TARGET = 5340

  it.each([
    [5300, 'ON_TRACK'],
    [5340, 'ON_TRACK'],
    [5341, 'COMPROMISE'],
    [5400, 'COMPROMISE'],
    [5401, 'AT_RISK'],
    [5480, 'AT_RISK'],
  ])('%i against a 5340 target is %s', (projected, expected) => {
    expect(projectionStatus(projected, TARGET)).toBe(expected)
  })

  it('treats exactly the threshold as a compromise, not yet at risk', () => {
    expect(projectionStatus(TARGET + AT_RISK_THRESHOLD_SECONDS, TARGET)).toBe(
      'COMPROMISE',
    )
  })

  // Regression: the Plan screen and the Today insight card each had their own
  // threshold, so a projection 90s over rendered amber on one and red on the
  // other. One definition now serves both.
  it('gives one answer for a projection both screens render', () => {
    expect(projectionStatus(TARGET + 90, TARGET)).toBe('AT_RISK')
  })
})
