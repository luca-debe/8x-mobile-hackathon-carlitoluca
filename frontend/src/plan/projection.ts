import type { Session } from '@/domain/contract'
import type { SlotEvaluation, SlotViolation } from './constraints'

/**
 * Local goal-time estimation.
 *
 * IMPORTANT: this is a heuristic, not the model. It exists so the number
 * pinned to a drag can update at 60fps without a network round trip
 * (SPEC.md § Signature interactions). The resolver's `projectedTimeSeconds`
 * is authoritative and overwrites anything computed here the moment it lands.
 *
 * See the open question at the end of SPEC.md — whether the backend's number
 * is a real model output or its own heuristic is still unresolved. This
 * module is deliberately transparent about being the latter.
 */

/**
 * Total goal-time seconds at stake across the whole remaining plan — what the
 * race would cost you if you did none of the remaining training.
 *
 * Calibrated for the Berlin Marathon plan (3:15:00 target, 29 sessions,
 * total training load 1972). 90 minutes puts an untrained finish around 4:45,
 * which is realistic, and prices a single 20km long run (4.8% of the plan)
 * at roughly 4:20 — enough to feel like a decision, not so much that the
 * number stops being believable.
 *
 * Was 1800 when the target was a 1:29 HYROX; a marathon has far more time on
 * the table, so the same fractional contribution has to buy more seconds.
 */
export const TOTAL_STAKE_SECONDS = 5400

/** Fraction of a session's stake lost for each kind of compromise. */
const PENALTY: Record<SlotViolation, number> = {
  // The session cannot happen at all.
  OVERLAPS_COMMITMENT: 1,
  BEFORE_EARLIEST_START: 1,
  AFTER_LATEST_END: 1,
  OUTSIDE_USER_WINDOW: 1,
  // The session happens, but degraded.
  INSUFFICIENT_RECOVERY: 0.35,
  BELOW_MIN_DURATION: 0.5,
}

/** Goal-time seconds lost if this session is dropped entirely. */
export function sessionStake(session: Session): number {
  return Math.round(session.goalContribution * TOTAL_STAKE_SECONDS)
}

/**
 * Estimated goal-time cost of placing `session` in a slot with the given
 * evaluation. A clean slot costs nothing. Multiple violations take the worst
 * one rather than compounding — a session that both collides and is too short
 * is simply lost, not doubly lost.
 */
export function estimateDelta(session: Session, evaluation: SlotEvaluation): number {
  if (evaluation.valid) return 0
  const worst = Math.max(...evaluation.violations.map((v) => PENALTY[v]))
  return Math.round(sessionStake(session) * worst)
}

/** Cost of skipping a session outright. */
export function skipCost(session: Session): number {
  return sessionStake(session)
}

/**
 * Seconds past target the projection is allowed to sit before it stops being
 * a rounding error and starts being a problem. On a 1:29 goal, a minute is the
 * line.
 */
export const AT_RISK_THRESHOLD_SECONDS = 60

export type ProjectionStatus = 'ON_TRACK' | 'COMPROMISE' | 'AT_RISK'

/**
 * How the projection stands against the target.
 *
 * Single definition on purpose: the Plan screen and the Today insight card
 * previously each had their own threshold, so a projection 90s over target
 * rendered amber on one screen and red on the other.
 */
export function projectionStatus(
  currentProjectedTimeSeconds: number,
  targetTimeSeconds: number,
): ProjectionStatus {
  const over = currentProjectedTimeSeconds - targetTimeSeconds
  if (over <= 0) return 'ON_TRACK'
  return over > AT_RISK_THRESHOLD_SECONDS ? 'AT_RISK' : 'COMPROMISE'
}
