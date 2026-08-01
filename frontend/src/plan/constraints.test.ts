import type { Commitment, Preferences, Session } from '@/domain/contract'
import { HARD_SESSION_LOAD, evaluateSlot, isHardSession } from './constraints'

const preferences: Preferences = {
  timezone: 'Europe/Berlin',
  weekday: { earliestStart: '06:00', latestEnd: '21:30' },
  weekend: { earliestStart: '07:30', latestEnd: '19:00' },
  maxSessionsPerWeek: 6,
  pinnedSessionIds: [],
  voiceEnabled: true,
}

/** Tuesday 4 Aug 2026 tempo — the hero-conflict session. */
const tempo = (over: Partial<Session> = {}): Session => ({
  id: 'ses_tempo',
  kind: 'SESSION',
  mobility: 'MOVABLE',
  title: '10km Tempo Run',
  start: '2026-08-04T19:00:00+02:00',
  end: '2026-08-04T20:15:00+02:00',
  discipline: 'RUN',
  sessionType: 'TEMPO',
  status: 'PLANNED',
  durationMinutes: 75,
  distanceKm: 10,
  load: 82,
  goalContribution: 0.07,
  fidelity: 1,
  constraints: {
    minHoursFromHardSession: 48,
    requiresLocation: 'OUTDOOR',
    earliestStart: '06:00',
    latestEnd: '20:30',
    minDurationMinutes: 50,
  },
  description: '',
  completedFrom: null,
  ...over,
})

const commitment = (over: Partial<Commitment> = {}): Commitment => ({
  id: 'evt_kickoff',
  kind: 'COMMITMENT',
  mobility: 'FIXED',
  title: 'Kickoff — Acme Procurement',
  start: '2026-08-04T19:00:00+02:00',
  end: '2026-08-04T20:30:00+02:00',
  source: 'WORK',
  location: 'Teams',
  isAllDay: false,
  attendeeCount: 9,
  ...over,
})

const at = (iso: string) => new Date(iso)

const evaluate = (over: Partial<Parameters<typeof evaluateSlot>[0]> = {}) =>
  evaluateSlot({
    session: tempo(),
    proposedStart: at('2026-08-05T06:30:00+02:00'),
    commitments: [],
    otherSessions: [],
    preferences,
    ...over,
  })

describe('isHardSession', () => {
  it('treats a session at or above the load threshold as hard', () => {
    expect(isHardSession(tempo({ load: HARD_SESSION_LOAD }))).toBe(true)
    expect(isHardSession(tempo({ load: 96 }))).toBe(true)
  })

  it('treats a recovery-load session as not hard', () => {
    expect(isHardSession(tempo({ load: 28 }))).toBe(false)
  })

  it('never treats a skipped session as hard, because it did not happen', () => {
    expect(isHardSession(tempo({ load: 96, status: 'SKIPPED' }))).toBe(false)
  })

  it('still treats a completed hard session as hard, because it did happen', () => {
    expect(isHardSession(tempo({ load: 96, status: 'COMPLETED' }))).toBe(true)
  })
})

describe('evaluateSlot', () => {
  it('accepts a slot with no commitments and no nearby hard sessions', () => {
    const result = evaluate()
    expect(result.valid).toBe(true)
    expect(result.violations).toEqual([])
  })

  describe('collision with fixed commitments', () => {
    it('rejects a slot that overlaps a commitment', () => {
      const result = evaluate({
        proposedStart: at('2026-08-04T19:00:00+02:00'),
        commitments: [commitment()],
      })
      expect(result.valid).toBe(false)
      expect(result.violations).toContain('OVERLAPS_COMMITMENT')
    })

    it('rejects a slot that only partially overlaps at the tail', () => {
      const result = evaluate({
        proposedStart: at('2026-08-04T18:00:00+02:00'),
        commitments: [commitment()],
      })
      expect(result.violations).toContain('OVERLAPS_COMMITMENT')
    })

    it('accepts a slot that ends exactly when a commitment starts', () => {
      const result = evaluate({
        // 17:45 + 75m = 19:00, the moment the kickoff begins.
        proposedStart: at('2026-08-04T17:45:00+02:00'),
        commitments: [commitment()],
      })
      expect(result.violations).not.toContain('OVERLAPS_COMMITMENT')
    })

    it('accepts a slot that starts exactly when a commitment ends', () => {
      const result = evaluate({
        session: tempo({ constraints: { ...tempo().constraints, latestEnd: '23:00' } }),
        proposedStart: at('2026-08-04T20:30:00+02:00'),
        commitments: [commitment()],
      })
      expect(result.violations).not.toContain('OVERLAPS_COMMITMENT')
    })

    it('rejects any slot on a day covered by an all-day commitment', () => {
      const wedding = commitment({
        id: 'evt_wedding',
        title: 'Anna & Tom — Wedding',
        start: '2026-08-09T00:00:00+02:00',
        end: '2026-08-09T23:59:00+02:00',
        source: 'PERSONAL',
        isAllDay: true,
      })
      const result = evaluate({
        proposedStart: at('2026-08-09T09:00:00+02:00'),
        commitments: [wedding],
      })
      expect(result.violations).toContain('OVERLAPS_COMMITMENT')
    })
  })

  describe('session time-of-day constraints', () => {
    it('rejects a start before the session earliest start', () => {
      const result = evaluate({ proposedStart: at('2026-08-05T05:15:00+02:00') })
      expect(result.violations).toContain('BEFORE_EARLIEST_START')
    })

    it('rejects a session that would end after its latest end', () => {
      // 20:00 + 75m = 21:15, past the 20:30 latest end.
      const result = evaluate({ proposedStart: at('2026-08-05T20:00:00+02:00') })
      expect(result.violations).toContain('AFTER_LATEST_END')
    })

    it('accepts a session ending exactly at its latest end', () => {
      // 19:15 + 75m = 20:30 exactly.
      const result = evaluate({ proposedStart: at('2026-08-05T19:15:00+02:00') })
      expect(result.violations).not.toContain('AFTER_LATEST_END')
    })
  })

  describe('user training windows', () => {
    it('rejects a weekday slot outside the weekday window', () => {
      const nightOwl = tempo({
        constraints: { ...tempo().constraints, earliestStart: '00:00', latestEnd: '23:59' },
      })
      // Wednesday 05:00 — inside the session's own window, outside the user's 06:00.
      const result = evaluate({
        session: nightOwl,
        proposedStart: at('2026-08-05T05:00:00+02:00'),
      })
      expect(result.violations).toContain('OUTSIDE_USER_WINDOW')
    })

    it('applies the weekend window on Saturday, not the weekday one', () => {
      const anyTime = tempo({
        constraints: { ...tempo().constraints, earliestStart: '00:00', latestEnd: '23:59' },
      })
      // Saturday 06:30 — fine on a weekday, before the 07:30 weekend start.
      const result = evaluate({
        session: anyTime,
        proposedStart: at('2026-08-08T06:30:00+02:00'),
      })
      expect(result.violations).toContain('OUTSIDE_USER_WINDOW')
    })

    it('applies the weekend window on Sunday', () => {
      const anyTime = tempo({
        constraints: { ...tempo().constraints, earliestStart: '00:00', latestEnd: '23:59' },
      })
      const result = evaluate({
        session: anyTime,
        proposedStart: at('2026-08-09T08:00:00+02:00'),
      })
      expect(result.violations).not.toContain('OUTSIDE_USER_WINDOW')
    })
  })

  describe('recovery between hard sessions', () => {
    const hardOnMonday = tempo({
      id: 'ses_mon_sim',
      load: 96,
      status: 'PLANNED',
      start: '2026-08-03T18:00:00+02:00',
      end: '2026-08-03T19:30:00+02:00',
    })

    it('rejects a slot closer than minHoursFromHardSession to a hard session', () => {
      // Tue 06:30 is ~11h after Monday's 19:30 finish; the tempo needs 48h.
      const result = evaluate({
        proposedStart: at('2026-08-04T06:30:00+02:00'),
        otherSessions: [hardOnMonday],
      })
      expect(result.violations).toContain('INSUFFICIENT_RECOVERY')
    })

    it('accepts a slot beyond the required gap', () => {
      // Thu 06:30 start vs Mon 19:30 finish — 59h, clear of the 48h rule.
      const result = evaluate({
        proposedStart: at('2026-08-06T06:30:00+02:00'),
        otherSessions: [hardOnMonday],
      })
      expect(result.violations).not.toContain('INSUFFICIENT_RECOVERY')
    })

    it('rejects a gap that falls just short of the requirement', () => {
      // Wed 19:00 start vs Mon 19:30 finish — 47.5h against a 48h rule.
      // Regression guard: the boundary is the whole point of this constraint.
      const result = evaluate({
        proposedStart: at('2026-08-05T19:00:00+02:00'),
        otherSessions: [hardOnMonday],
      })
      expect(result.violations).toContain('INSUFFICIENT_RECOVERY')
    })

    it('measures the gap forwards as well as backwards', () => {
      const hardOnThursday = tempo({
        id: 'ses_thu_sim',
        load: 96,
        start: '2026-08-06T18:00:00+02:00',
        end: '2026-08-06T19:30:00+02:00',
      })
      // Wed 06:30 is only ~35h before Thursday's 18:00 start.
      const result = evaluate({
        proposedStart: at('2026-08-05T06:30:00+02:00'),
        otherSessions: [hardOnThursday],
      })
      expect(result.violations).toContain('INSUFFICIENT_RECOVERY')
    })

    it('ignores easy sessions when measuring recovery', () => {
      const easy = tempo({ id: 'ses_easy', load: 28, start: '2026-08-05T05:00:00+02:00', end: '2026-08-05T05:38:00+02:00' })
      const result = evaluate({
        proposedStart: at('2026-08-05T06:30:00+02:00'),
        otherSessions: [easy],
      })
      expect(result.violations).not.toContain('INSUFFICIENT_RECOVERY')
    })

    it('ignores a skipped hard session, because it never happened', () => {
      const result = evaluate({
        proposedStart: at('2026-08-04T06:30:00+02:00'),
        otherSessions: [{ ...hardOnMonday, status: 'SKIPPED' }],
      })
      expect(result.violations).not.toContain('INSUFFICIENT_RECOVERY')
    })

    it('does not measure a session against its own current placement', () => {
      const self = tempo({ load: 96 })
      // Moving the tempo two hours earlier on the same day must not trip the
      // 48h rule against the copy of itself still sitting in the plan.
      const result = evaluateSlot({
        session: self,
        proposedStart: at('2026-08-04T17:00:00+02:00'),
        commitments: [],
        otherSessions: [self],
        preferences,
      })
      expect(result.violations).not.toContain('INSUFFICIENT_RECOVERY')
    })
  })

  describe('duration', () => {
    it('rejects a duration below the session minimum', () => {
      const result = evaluate({ durationMinutes: 30 })
      expect(result.violations).toContain('BELOW_MIN_DURATION')
    })

    it('accepts a reduced-fidelity duration at exactly the minimum', () => {
      const result = evaluate({ durationMinutes: 50 })
      expect(result.violations).not.toContain('BELOW_MIN_DURATION')
    })
  })

  it('reports every violation rather than stopping at the first', () => {
    const result = evaluate({
      proposedStart: at('2026-08-04T05:00:00+02:00'),
      durationMinutes: 20,
      commitments: [commitment({ start: '2026-08-04T05:00:00+02:00', end: '2026-08-04T06:00:00+02:00' })],
    })
    expect(result.violations).toEqual(
      expect.arrayContaining([
        'OVERLAPS_COMMITMENT',
        'BEFORE_EARLIEST_START',
        'OUTSIDE_USER_WINDOW',
        'BELOW_MIN_DURATION',
      ]),
    )
    expect(result.valid).toBe(false)
  })
})
