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
    expect(sessionStake(session(0.0416))).toBe(225)
    expect(sessionStake(session(0.0482))).toBe(260)
  })

  // The recorded resolver response prices dropping the Tuesday tempo at 225s.
  // The local heuristic drives the live drag preview, so if the two drift the
  // number moves when the user lets go — which reads as a bug.
  it('stays close to the hero fixture cost for the tempo run', () => {
    expect(Math.abs(sessionStake(session(0.0416)) - 225)).toBeLessThanOrEqual(5)
  })

  // A marathon has far more time on the table than the 1:29 HYROX this was
  // originally calibrated for. Guards against silently reverting the change.
  it('prices a whole plan of missed training as a realistic blow-out', () => {
    expect(sessionStake(session(1))).toBe(5400)
  })

  it('costs nothing for a session that contributes nothing', () => {
    expect(sessionStake(session(0))).toBe(0)
  })
})

describe('skipCost', () => {
  it('is the full stake of the session', () => {
    expect(skipCost(session(0.0482))).toBe(Math.round(0.0482 * TOTAL_STAKE_SECONDS))
  })
})

describe('estimateDelta', () => {
  it('costs nothing for a valid slot', () => {
    expect(estimateDelta(session(0.0416), { valid: true, violations: [] })).toBe(0)
  })

  it('charges the full stake when the session cannot happen at all', () => {
    const delta = estimateDelta(session(0.0416), {
      valid: false,
      violations: ['OVERLAPS_COMMITMENT'],
    })
    expect(delta).toBe(225)
  })

  it('charges a partial cost when the session happens but under-recovered', () => {
    const delta = estimateDelta(session(0.0416), {
      valid: false,
      violations: ['INSUFFICIENT_RECOVERY'],
    })
    expect(delta).toBe(79)
    expect(delta).toBeLessThan(sessionStake(session(0.0416)))
  })

  it('charges half the stake for a session cut below its minimum duration', () => {
    expect(
      estimateDelta(session(0.0482), { valid: false, violations: ['BELOW_MIN_DURATION'] }),
    ).toBe(130)
  })

  it('takes the worst violation rather than compounding them', () => {
    const both = estimateDelta(session(0.0416), {
      valid: false,
      violations: ['INSUFFICIENT_RECOVERY', 'OVERLAPS_COMMITMENT'],
    })
    expect(both).toBe(225)
  })
})

describe('projectionStatus', () => {
  const TARGET = 11700

  it.each([
    [11650, 'ON_TRACK'],
    [11700, 'ON_TRACK'],
    [11701, 'COMPROMISE'],
    [11760, 'COMPROMISE'],
    [11761, 'AT_RISK'],
    [11955, 'AT_RISK'],
  ])('%i against a 3:15:00 target is %s', (projected, expected) => {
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
