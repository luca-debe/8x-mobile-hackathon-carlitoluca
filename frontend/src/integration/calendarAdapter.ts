import type {
  Commitment,
  Discipline,
  Goal,
  Session,
  SessionConstraints,
  SessionType,
} from '@/domain/contract'
import type {
  BackendAthleteGoal,
  BackendCalendar,
  BackendEvent,
  BackendRunType,
} from '@shared/wire'
import type { EditableEventField } from '@shared/coach'

/**
 * Backend wire format → app contract.
 *
 * Pure: no I/O, no clock, no imports from the store. The seam between what
 * Carlo's fixture says and what the UI needs, kept in one testable place.
 *
 * The backend does not send `constraints`, `load`, or `goalContribution`, and
 * the frontend cannot function without them — drag validity, the 48h recovery
 * rule, and every priced option depend on them. `SESSION_DEFAULTS` below
 * synthesises them per run type. They are FRONTEND ASSUMPTIONS, not backend
 * truth, and they are the first thing to delete once the backend sends real
 * values.
 */

export const RUN_TYPE_TO_SESSION_TYPE: Record<BackendRunType, SessionType> = {
  easy: 'EASY',
  steady: 'STEADY',
  tempo: 'TEMPO',
  intervals: 'INTERVALS',
  'race-pace': 'RACE_PACE',
  'long-run': 'LONG_RUN',
  'marathon-race': 'RACE',
  'mobility-stability': 'MOBILITY',
}

export const RUN_TYPE_TO_DISCIPLINE: Record<BackendRunType, Discipline> = {
  easy: 'RUN',
  steady: 'RUN',
  tempo: 'RUN',
  intervals: 'RUN',
  'race-pace': 'RUN',
  'long-run': 'RUN',
  'marathon-race': 'RUN',
  'mobility-stability': 'MOBILITY',
}

interface SessionDefault {
  /**
   * Training stress. `HARD_SESSION_LOAD` (70) is the line above which a
   * session imposes a recovery cost on its neighbours, so easy/steady/mobility
   * sit below it and quality work sits above.
   */
  load: number
  constraints: SessionConstraints
}

/**
 * FRONTEND ASSUMPTIONS. Delete when the backend sends these per event.
 *
 * Windows are deliberately generous except where the session genuinely cannot
 * move: the race has a start-line time, and long runs need daylight.
 */
export const SESSION_DEFAULTS: Record<BackendRunType, SessionDefault> = {
  easy: {
    load: 40,
    constraints: {
      minHoursFromHardSession: 12,
      requiresLocation: 'OUTDOOR',
      earliestStart: '06:00',
      latestEnd: '21:30',
      minDurationMinutes: 25,
    },
  },
  steady: {
    load: 55,
    constraints: {
      minHoursFromHardSession: 24,
      requiresLocation: 'OUTDOOR',
      earliestStart: '06:00',
      latestEnd: '21:00',
      minDurationMinutes: 35,
    },
  },
  'mobility-stability': {
    load: 25,
    constraints: {
      minHoursFromHardSession: 8,
      requiresLocation: 'ANY',
      earliestStart: '06:00',
      latestEnd: '22:00',
      minDurationMinutes: 20,
    },
  },
  tempo: {
    load: 82,
    constraints: {
      minHoursFromHardSession: 48,
      requiresLocation: 'OUTDOOR',
      earliestStart: '06:00',
      latestEnd: '20:30',
      minDurationMinutes: 40,
    },
  },
  'race-pace': {
    load: 85,
    constraints: {
      minHoursFromHardSession: 48,
      requiresLocation: 'OUTDOOR',
      earliestStart: '06:00',
      latestEnd: '20:30',
      minDurationMinutes: 40,
    },
  },
  intervals: {
    load: 88,
    constraints: {
      minHoursFromHardSession: 48,
      requiresLocation: 'OUTDOOR',
      earliestStart: '06:00',
      latestEnd: '20:30',
      minDurationMinutes: 45,
    },
  },
  'long-run': {
    load: 95,
    constraints: {
      minHoursFromHardSession: 24,
      requiresLocation: 'OUTDOOR',
      earliestStart: '06:30',
      latestEnd: '19:00',
      minDurationMinutes: 60,
    },
  },
  'marathon-race': {
    load: 100,
    constraints: {
      minHoursFromHardSession: 72,
      requiresLocation: 'OUTDOOR',
      // The start line does not move.
      earliestStart: '09:00',
      latestEnd: '14:00',
      minDurationMinutes: 180,
    },
  },
}

// ---------------------------------------------------------------------------
// Parsers
// ---------------------------------------------------------------------------

/** `"03:15:00"` → `11700`. Throws on anything that is not `HH:MM:SS`. */
export function parseGoalTime(goalTime: string): number {
  const match = /^(\d{1,2}):([0-5]\d):([0-5]\d)$/.exec(goalTime.trim())
  if (!match) throw new Error(`Unparseable goalTime: ${goalTime}`)
  const [, h, m, s] = match
  return Number(h) * 3600 + Number(m) * 60 + Number(s)
}

/**
 * `"20 km"` → `20`. Returns null when there is no distance to speak of, so
 * mobility sessions (`"0 km"`) do not claim to be zero-kilometre runs.
 */
export function parseDistanceKm(distance: string | undefined): number | null {
  if (!distance) return null
  const match = /(\d+(?:\.\d+)?)\s*km/i.exec(distance)
  if (!match) return null
  const km = Number(match[1])
  return km > 0 ? km : null
}

const durationMinutes = (event: BackendEvent): number =>
  Math.round(
    (new Date(event.endTime).getTime() - new Date(event.startTime).getTime()) / 60_000,
  )

// ---------------------------------------------------------------------------
// Adapters
// ---------------------------------------------------------------------------

export function adaptGoal(goal: BackendAthleteGoal): Goal {
  const targetTimeSeconds = parseGoalTime(goal.goalTime)
  return {
    id: `goal_${goal.eventName.toLowerCase().replace(/\s+/g, '_')}`,
    raceType: 'MARATHON',
    raceName: goal.eventName,
    raceDate: goal.eventDate,
    targetTimeSeconds,
    // No projection comes from the backend yet. Starting level with the target
    // is the honest default: the plan is on track until something displaces it.
    currentProjectedTimeSeconds: targetTimeSeconds,
    confidence: 0.7,
    skipBudgetRemaining: 3,
  }
}

const isTraining = (event: BackendEvent): boolean => event.calendar === 'training'

function adaptCommitment(event: BackendEvent): Commitment {
  return {
    id: event.id,
    kind: 'COMMITMENT',
    mobility: 'FIXED',
    title: event.title,
    start: event.startTime,
    end: event.endTime,
    source: event.calendar === 'work' ? 'WORK' : 'PERSONAL',
    location: null,
    // The backend has no all-day concept; nothing in the fixture spans a
    // whole day, so treating everything as timed is accurate today.
    isAllDay: false,
    attendeeCount: null,
  }
}

/**
 * `goalContribution` is assigned in `adaptCalendar`, which is the only place
 * that can see the whole plan and therefore the only place that can work out
 * a session's share of it.
 */
function adaptSession(event: BackendEvent): Session {
  const runType = event.runType ?? 'easy'
  const defaults = SESSION_DEFAULTS[runType]
  const minutes = durationMinutes(event)

  return {
    id: event.id,
    kind: 'SESSION',
    mobility: 'MOVABLE',
    title: event.title,
    start: event.startTime,
    end: event.endTime,
    discipline: RUN_TYPE_TO_DISCIPLINE[runType],
    sessionType: RUN_TYPE_TO_SESSION_TYPE[runType],
    status: 'PLANNED',
    durationMinutes: minutes,
    distanceKm: parseDistanceKm(event.distance),
    load: defaults.load,
    // Overwritten by adaptCalendar once the whole plan is known.
    goalContribution: 0,
    fidelity: 1,
    constraints: {
      ...defaults.constraints,
      // Never demand a longer minimum than the session actually is; a 20-minute
      // mobility slot must not be born already in violation.
      minDurationMinutes: Math.min(defaults.constraints.minDurationMinutes, minutes),
    },
    description: [event.description, event.pace].filter(Boolean).join(' · '),
    completedFrom: null,
  }
}

export function adaptEvent(event: BackendEvent): Commitment | Session {
  return isTraining(event) ? adaptSession(event) : adaptCommitment(event)
}

export interface AdaptedCalendar {
  goal: Goal
  sessions: Session[]
  commitments: Commitment[]
  /** The race. Must never be rescheduled — seed into `pinnedSessionIds`. */
  raceSessionId: string | null
}

export function adaptCalendar(calendar: BackendCalendar): AdaptedCalendar {
  const sessions: Session[] = []
  const commitments: Commitment[] = []

  for (const event of calendar.events) {
    const adapted = adaptEvent(event)
    if (adapted.kind === 'SESSION') sessions.push(adapted)
    else commitments.push(adapted)
  }

  // A session's share of the goal is its share of the plan's total training
  // load. Everything downstream prices from this, so it has to sum to 1 across
  // the plan or the stake maths drifts.
  const totalLoad = sessions.reduce((sum, s) => sum + s.load, 0)
  const withContribution = sessions.map((s) => ({
    ...s,
    goalContribution: totalLoad > 0 ? s.load / totalLoad : 0,
  }))

  const race = withContribution.find((s) => s.sessionType === 'RACE')

  const byStart = (a: { start: string }, b: { start: string }) =>
    new Date(a.start).getTime() - new Date(b.start).getTime()

  return {
    goal: adaptGoal(calendar.athleteGoal),
    sessions: withContribution.sort(byStart),
    commitments: commitments.sort(byStart),
    raceSessionId: race?.id ?? null,
  }
}

/**
 * Apply a coach proposal's `after` fields to a session.
 *
 * The coach speaks the wire's vocabulary — `runType`, `distance: "6 km"`,
 * `startTime` — because `shared/coach.ts` mirrors the backend's own
 * `ProposedChange`. Translating that into the contract is the same job this
 * file already does for the calendar, so it lives here rather than in the
 * store: one place that knows `"6 km"` is a number and `"tempo"` is a
 * discipline plus a session type.
 *
 * Unknown keys are ignored rather than thrown on. `EditableEventField` is the
 * closed set the backend validates against; anything outside it should not
 * silently become part of a session.
 */
export function applyProposedFields(
  session: Session,
  after: Partial<Record<EditableEventField, string>>,
): Session {
  let next: Session = { ...session }

  if (after.title) next.title = after.title

  if (after.startTime || after.endTime) {
    const start = after.startTime ?? next.start
    const end = after.endTime ?? next.end
    next.start = start
    next.end = end
    next.durationMinutes = Math.max(
      1,
      Math.round((new Date(end).getTime() - new Date(start).getTime()) / 60_000),
    )
    // A session moved out of a collision is no longer in one. Same rule the
    // store applies to a drag, so the two routes cannot disagree.
    if (next.status === 'IN_CONFLICT') next.status = 'MOVED'
  }

  if (after.runType && isBackendRunType(after.runType)) {
    const defaults = SESSION_DEFAULTS[after.runType]
    next.discipline = RUN_TYPE_TO_DISCIPLINE[after.runType]
    next.sessionType = RUN_TYPE_TO_SESSION_TYPE[after.runType]
    next.load = defaults.load
    next.constraints = {
      ...defaults.constraints,
      minDurationMinutes: Math.min(
        defaults.constraints.minDurationMinutes,
        next.durationMinutes,
      ),
    }
  }

  if (after.distance) next.distanceKm = parseDistanceKm(after.distance)

  // Pace has no field of its own in the contract, so it joins the description —
  // exactly as `adaptSession` does when the calendar first arrives.
  if (after.description || after.pace) {
    const body = after.description ?? session.description
    next.description = [body, after.pace].filter(Boolean).join(' · ')
  }

  return next
}

const isBackendRunType = (value: string): value is BackendRunType =>
  value in RUN_TYPE_TO_DISCIPLINE
