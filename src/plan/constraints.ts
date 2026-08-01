import type { Commitment, Preferences, Session, TrainingWindow } from '@/domain/contract'

/**
 * Local constraint evaluation.
 *
 * This is the logic the drag UI depends on: it answers "is this slot valid?"
 * without a network round trip, which is why dragging feels instant and still
 * respects real rules. The backend uses the same `constraints` fields
 * authoritatively. SPEC.md § Core domain model.
 *
 * Pure. No dates from the ambient clock, no I/O.
 */

/**
 * Load at or above which a session imposes a recovery cost on its neighbours.
 *
 * Sits between a strength session (50-55) and a threshold effort (82), so
 * intervals, tempo, long runs and simulations count as hard while easy and
 * recovery runs do not.
 */
export const HARD_SESSION_LOAD = 70

export type SlotViolation =
  | 'OVERLAPS_COMMITMENT'
  | 'BEFORE_EARLIEST_START'
  | 'AFTER_LATEST_END'
  | 'OUTSIDE_USER_WINDOW'
  | 'INSUFFICIENT_RECOVERY'
  | 'BELOW_MIN_DURATION'

export interface SlotEvaluation {
  valid: boolean
  violations: SlotViolation[]
}

export interface EvaluateSlotInput {
  session: Session
  proposedStart: Date
  /** Defaults to the session's own duration. Pass a shorter one for reduced fidelity. */
  durationMinutes?: number
  commitments: Commitment[]
  /** The rest of the plan. The session under evaluation is filtered out by id. */
  otherSessions: Session[]
  preferences: Preferences
}

const MINUTE_MS = 60_000
const HOUR_MS = 3_600_000

/** Minutes since local midnight. */
const minutesIntoDay = (d: Date) => d.getHours() * 60 + d.getMinutes()

/** `"06:30"` → 390. */
const parseClock = (hhmm: string): number => {
  const [h, m] = hhmm.split(':')
  return Number(h) * 60 + Number(m)
}

const isWeekend = (d: Date) => d.getDay() === 0 || d.getDay() === 6

const windowFor = (d: Date, preferences: Preferences): TrainingWindow =>
  isWeekend(d) ? preferences.weekend : preferences.weekday

const overlaps = (aStart: number, aEnd: number, bStart: number, bEnd: number) =>
  aStart < bEnd && bStart < aEnd

/**
 * A session counts as hard if it is loaded enough to need recovery around it
 * AND it actually happened or is still going to. A skipped session imposes no
 * recovery cost.
 */
export function isHardSession(session: Session): boolean {
  if (session.status === 'SKIPPED' || session.status === 'MISSED') return false
  return session.load >= HARD_SESSION_LOAD
}

export function evaluateSlot(input: EvaluateSlotInput): SlotEvaluation {
  const { session, proposedStart, commitments, otherSessions, preferences } = input
  const durationMinutes = input.durationMinutes ?? session.durationMinutes

  const violations: SlotViolation[] = []

  const startMs = proposedStart.getTime()
  const endMs = startMs + durationMinutes * MINUTE_MS
  const proposedEnd = new Date(endMs)

  // --- Duration -----------------------------------------------------------
  if (durationMinutes < session.constraints.minDurationMinutes) {
    violations.push('BELOW_MIN_DURATION')
  }

  // --- Fixed commitments --------------------------------------------------
  // All-day commitments block their whole calendar day regardless of the
  // stored end time, which is often 23:59 rather than true midnight.
  const collides = commitments.some((c) => {
    const cStart = new Date(c.start)
    const cEnd = new Date(c.end)
    if (c.isAllDay) {
      const dayStart = new Date(
        cStart.getFullYear(),
        cStart.getMonth(),
        cStart.getDate(),
      ).getTime()
      return overlaps(startMs, endMs, dayStart, dayStart + 24 * HOUR_MS)
    }
    return overlaps(startMs, endMs, cStart.getTime(), cEnd.getTime())
  })
  if (collides) violations.push('OVERLAPS_COMMITMENT')

  // --- Session time-of-day bounds ----------------------------------------
  if (minutesIntoDay(proposedStart) < parseClock(session.constraints.earliestStart)) {
    violations.push('BEFORE_EARLIEST_START')
  }
  // Compare against the start day so a session running past midnight is late,
  // not spuriously early.
  const endMinutesFromStartDay =
    minutesIntoDay(proposedStart) + durationMinutes
  if (endMinutesFromStartDay > parseClock(session.constraints.latestEnd)) {
    violations.push('AFTER_LATEST_END')
  }

  // --- User's own training window ----------------------------------------
  const userWindow = windowFor(proposedStart, preferences)
  const outsideUserWindow =
    minutesIntoDay(proposedStart) < parseClock(userWindow.earliestStart) ||
    endMinutesFromStartDay > parseClock(userWindow.latestEnd)
  if (outsideUserWindow) violations.push('OUTSIDE_USER_WINDOW')

  // --- Recovery from hard sessions ---------------------------------------
  const requiredGapMs = session.constraints.minHoursFromHardSession * HOUR_MS
  const tooClose = otherSessions
    .filter((s) => s.id !== session.id)
    .filter(isHardSession)
    .some((s) => {
      const oStart = new Date(s.start).getTime()
      const oEnd = new Date(s.end).getTime()
      if (overlaps(startMs, endMs, oStart, oEnd)) return true
      const gap = startMs >= oEnd ? startMs - oEnd : oStart - endMs
      return gap < requiredGapMs
    })
  if (tooClose) violations.push('INSUFFICIENT_RECOVERY')

  void proposedEnd // kept for readability of the bounds logic above

  return { valid: violations.length === 0, violations }
}
