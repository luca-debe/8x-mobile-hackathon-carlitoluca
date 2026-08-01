import type { Commitment, Preferences, Session } from '@/domain/contract'
import type { AdaptedCalendar } from './calendarAdapter'

/**
 * The demo scenario.
 *
 * Carlo's fixture is an already-solved plan: across all 94 events there is not
 * a single collision between training and a fixed commitment. Nothing to
 * resolve means nothing to demo, so the conflicts are injected here rather
 * than edited into his file — which keeps `backend/fixtures/calendar.json`
 * pristine and, more importantly, is truer to the product. The premise was
 * never "your plan was built wrong"; it was "a meeting just landed on it".
 *
 * Three injected commitments produce the three recorded resolver scenarios in
 * `mock/conflicts.json`. Delete this module once the backend detects conflicts
 * against a live calendar.
 */

/** Sessions the demo puts in conflict. Ids are Carlo's, verified in his fixture. */
export const DEMO_CONFLICTS = {
  /** Hero: three priced options, one recommended. */
  hero: 'training-2026-08-04-tempo',
  /** Free move: one option, costs nothing. */
  freeMove: 'training-2026-08-05-mobility',
  /** Dead end: no valid slot, revised target offered. */
  deadEnd: 'training-2026-08-08-long-run',
} as const

/**
 * The meetings and plans that create the conflicts. Times deliberately bracket
 * each session generously so the overlap does not depend on the exact
 * durations in Carlo's fixture.
 */
const INJECTED_COMMITMENTS: Commitment[] = [
  {
    id: 'work-2026-08-04-acme-kickoff',
    kind: 'COMMITMENT',
    mobility: 'FIXED',
    title: 'Kickoff — Acme Procurement',
    start: '2026-08-04T06:30:00+02:00',
    end: '2026-08-04T09:00:00+02:00',
    source: 'WORK',
    location: 'Teams',
    isAllDay: false,
    attendeeCount: 9,
  },
  {
    id: 'work-2026-08-05-standup',
    kind: 'COMMITMENT',
    mobility: 'FIXED',
    title: 'Engineering standup',
    start: '2026-08-05T07:15:00+02:00',
    end: '2026-08-05T08:00:00+02:00',
    source: 'WORK',
    location: 'Teams',
    isAllDay: false,
    attendeeCount: 12,
  },
  {
    id: 'personal-2026-08-08-wedding',
    kind: 'COMMITMENT',
    mobility: 'FIXED',
    title: 'Anna & Tom — Wedding, Starnberg',
    start: '2026-08-08T06:00:00+02:00',
    end: '2026-08-08T23:00:00+02:00',
    source: 'PERSONAL',
    location: 'Starnberg',
    isAllDay: true,
    attendeeCount: null,
  },
]

/**
 * Derived from Carlo's data: his work blocks run 09:30–19:30 on weekdays and
 * every training session is scheduled at 07:00–07:30, so an early window is
 * what this athlete actually uses.
 */
function preferencesFor(raceSessionId: string | null): Preferences {
  return {
    timezone: 'Europe/Berlin',
    weekday: { earliestStart: '05:30', latestEnd: '21:30' },
    weekend: { earliestStart: '06:30', latestEnd: '19:00' },
    maxSessionsPerWeek: 7,
    // The start line does not move.
    pinnedSessionIds: raceSessionId ? [raceSessionId] : [],
    voiceEnabled: true,
  }
}

/**
 * Slightly behind target rather than exactly on it.
 *
 * The adapter starts the projection level with the goal because the backend
 * sends no projection. A demo that opens perfectly on target has nothing to
 * lose, so the seed puts 30 seconds on the board — enough for the insight card
 * to read "30s over" and for a good resolution to visibly claw some back.
 */
const SEED_PROJECTION_OVERSHOOT_SECONDS = 30

export interface DemoSeed {
  goal: AdaptedCalendar['goal']
  sessions: Session[]
  commitments: Commitment[]
  preferences: Preferences
}

export function buildDemoSeed(adapted: AdaptedCalendar): DemoSeed {
  const conflictIds = new Set<string>(Object.values(DEMO_CONFLICTS))

  const sessions = adapted.sessions.map((session) =>
    conflictIds.has(session.id)
      ? { ...session, status: 'IN_CONFLICT' as const }
      : session,
  )

  const commitments = [...adapted.commitments, ...INJECTED_COMMITMENTS].sort(
    (a, b) => new Date(a.start).getTime() - new Date(b.start).getTime(),
  )

  return {
    goal: {
      ...adapted.goal,
      currentProjectedTimeSeconds:
        adapted.goal.targetTimeSeconds + SEED_PROJECTION_OVERSHOOT_SECONDS,
    },
    sessions,
    commitments,
    preferences: preferencesFor(adapted.raceSessionId),
  }
}
