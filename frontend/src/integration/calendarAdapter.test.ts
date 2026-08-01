import { evaluateSlot } from '@/plan/constraints'
import type { Preferences } from '@/domain/contract'
import {
  SESSION_DEFAULTS,
  adaptCalendar,
  adaptEvent,
  adaptGoal,
  parseDistanceKm,
  parseGoalTime,
} from './calendarAdapter'
import type { BackendCalendar, BackendEvent } from '@shared/wire'
import fixture from './__fixtures__/backendCalendar.json'

const backend = fixture as BackendCalendar
const adapted = adaptCalendar(backend)

const event = (over: Partial<BackendEvent> = {}): BackendEvent => ({
  id: 'training-2026-08-02-long-run',
  title: 'Long run',
  startTime: '2026-08-02T07:00:00+02:00',
  endTime: '2026-08-02T08:50:00+02:00',
  description: 'Aerobic base long run.',
  calendar: 'training',
  runType: 'long-run',
  distance: '20 km',
  pace: '5:30 min/km',
  ...over,
})

describe('parseGoalTime', () => {
  it.each([
    ['03:15:00', 11700],
    ['01:29:00', 5340],
    ['00:00:01', 1],
    ['10:00:00', 36000],
  ])('%s is %i seconds', (input, expected) => {
    expect(parseGoalTime(input)).toBe(expected)
  })

  it('tolerates surrounding whitespace', () => {
    expect(parseGoalTime('  03:15:00 ')).toBe(11700)
  })

  it.each(['3:15', '', 'soon', '03:75:00', '03:15:99'])(
    'throws on unparseable input %p rather than silently returning zero',
    (bad) => {
      expect(() => parseGoalTime(bad)).toThrow(/Unparseable goalTime/)
    },
  )
})

describe('parseDistanceKm', () => {
  it.each([
    ['20 km', 20],
    ['32 km', 32],
    ['13 km', 13],
  ])('%s is %i', (input, expected) => {
    expect(parseDistanceKm(input)).toBe(expected)
  })

  // Mobility sessions carry "0 km"; reporting 0 would claim they are runs.
  it('treats a zero distance as no distance', () => {
    expect(parseDistanceKm('0 km')).toBeNull()
  })

  it('returns null when the field is absent', () => {
    expect(parseDistanceKm(undefined)).toBeNull()
  })

  it('returns null rather than throwing on an unexpected format', () => {
    expect(parseDistanceKm('a half marathon')).toBeNull()
  })
})

describe('adaptGoal', () => {
  const goal = adaptGoal(backend.athleteGoal)

  it('converts the formatted goal time to integer seconds', () => {
    expect(goal.targetTimeSeconds).toBe(11700)
  })

  it('carries the race name and date through', () => {
    expect(goal.raceName).toBe('Berlin Marathon')
    expect(goal.raceDate).toBe('2026-09-27')
  })

  it('is a marathon', () => {
    expect(goal.raceType).toBe('MARATHON')
  })

  // The backend sends no projection. Starting level with the target says
  // "on track until something displaces it", which is true and testable.
  it('starts the projection level with the target', () => {
    expect(goal.currentProjectedTimeSeconds).toBe(goal.targetTimeSeconds)
  })
})

describe('adaptEvent', () => {
  it('makes a training event a movable session', () => {
    const result = adaptEvent(event())
    expect(result.kind).toBe('SESSION')
    expect(result.mobility).toBe('MOVABLE')
  })

  it.each([
    ['work' as const, 'WORK'],
    ['personal' as const, 'PERSONAL'],
  ])('makes a %s event a fixed commitment sourced %s', (calendar, source) => {
    const result = adaptEvent(event({ calendar, runType: undefined }))
    expect(result.kind).toBe('COMMITMENT')
    expect(result.mobility).toBe('FIXED')
    if (result.kind !== 'COMMITMENT') throw new Error('expected COMMITMENT')
    expect(result.source).toBe(source)
  })

  it('renames startTime and endTime onto the contract', () => {
    const result = adaptEvent(event())
    expect(result.start).toBe('2026-08-02T07:00:00+02:00')
    expect(result.end).toBe('2026-08-02T08:50:00+02:00')
  })

  it('derives duration from the timestamps', () => {
    const result = adaptEvent(event())
    if (result.kind !== 'SESSION') throw new Error('expected SESSION')
    expect(result.durationMinutes).toBe(110)
  })

  it('keeps the pace in the description, since the contract has nowhere else for it', () => {
    const result = adaptEvent(event())
    if (result.kind !== 'SESSION') throw new Error('expected SESSION')
    expect(result.description).toContain('5:30 min/km')
  })

  it('never sets a minimum duration longer than the session itself', () => {
    // A 20-minute mobility slot must not be born already in violation of the
    // 20-minute floor it shares with longer sessions.
    const short = adaptEvent(
      event({
        runType: 'long-run',
        startTime: '2026-08-02T07:00:00+02:00',
        endTime: '2026-08-02T07:30:00+02:00',
      }),
    )
    if (short.kind !== 'SESSION') throw new Error('expected SESSION')
    expect(short.constraints.minDurationMinutes).toBeLessThanOrEqual(
      short.durationMinutes,
    )
  })

  it('marks the race as a RACE session', () => {
    const result = adaptEvent(event({ runType: 'marathon-race', title: 'Berlin Marathon' }))
    if (result.kind !== 'SESSION') throw new Error('expected SESSION')
    expect(result.sessionType).toBe('RACE')
  })

  it('puts mobility work on the mobility discipline, not RUN', () => {
    const result = adaptEvent(event({ runType: 'mobility-stability', distance: '0 km' }))
    if (result.kind !== 'SESSION') throw new Error('expected SESSION')
    expect(result.discipline).toBe('MOBILITY')
    expect(result.distanceKm).toBeNull()
  })
})

describe('SESSION_DEFAULTS', () => {
  // The 48h recovery rule keys off load via isHardSession (threshold 70).
  it.each(['tempo', 'race-pace', 'intervals', 'long-run', 'marathon-race'] as const)(
    '%s is loaded hard enough to demand recovery',
    (runType) => {
      expect(SESSION_DEFAULTS[runType].load).toBeGreaterThanOrEqual(70)
    },
  )

  it.each(['easy', 'steady', 'mobility-stability'] as const)(
    '%s stays below the hard-session threshold',
    (runType) => {
      expect(SESSION_DEFAULTS[runType].load).toBeLessThan(70)
    },
  )

  it('gives every run type a start window that opens before it closes', () => {
    for (const [runType, def] of Object.entries(SESSION_DEFAULTS)) {
      expect(def.constraints.earliestStart < def.constraints.latestEnd).toBe(true)
    }
  })
})

describe('adaptCalendar over the real fixture', () => {
  it('adapts every event without dropping any', () => {
    expect(adapted.sessions.length + adapted.commitments.length).toBe(
      backend.events.length,
    )
    expect(backend.events).toHaveLength(94)
  })

  it('splits the calendar on mobility, not on work-versus-personal', () => {
    expect(adapted.sessions).toHaveLength(29)
    expect(adapted.commitments).toHaveLength(65)
    expect(adapted.sessions.every((s) => s.mobility === 'MOVABLE')).toBe(true)
    expect(adapted.commitments.every((c) => c.mobility === 'FIXED')).toBe(true)
  })

  // A run type the union does not cover would fail typecheck, but a value
  // slipping through as undefined would silently become an easy run.
  it('maps every run type in the fixture to a real session type', () => {
    expect(adapted.sessions.every((s) => s.sessionType !== undefined)).toBe(true)
    expect(new Set(adapted.sessions.map((s) => s.sessionType))).toEqual(
      new Set([
        'EASY',
        'STEADY',
        'TEMPO',
        'INTERVALS',
        'RACE_PACE',
        'LONG_RUN',
        'RACE',
        'MOBILITY',
      ]),
    )
  })

  it('gives every session a full constraints object', () => {
    for (const s of adapted.sessions) {
      expect(s.constraints.minHoursFromHardSession).toBeGreaterThan(0)
      expect(s.constraints.earliestStart).toMatch(/^\d{2}:\d{2}$/)
      expect(s.constraints.latestEnd).toMatch(/^\d{2}:\d{2}$/)
      expect(s.constraints.minDurationMinutes).toBeGreaterThan(0)
    }
  })

  it('spreads goal contribution across the whole plan, summing to one', () => {
    const total = adapted.sessions.reduce((sum, s) => sum + s.goalContribution, 0)
    expect(total).toBeCloseTo(1, 6)
  })

  it('weights a long run above an easy run', () => {
    const long = adapted.sessions.find((s) => s.sessionType === 'LONG_RUN')!
    const easy = adapted.sessions.find((s) => s.sessionType === 'EASY')!
    expect(long.goalContribution).toBeGreaterThan(easy.goalContribution)
  })

  it('identifies the race so it can be pinned', () => {
    expect(adapted.raceSessionId).toBeTruthy()
    const race = adapted.sessions.find((s) => s.id === adapted.raceSessionId)!
    expect(race.sessionType).toBe('RACE')
    expect(race.start.startsWith('2026-09-27')).toBe(true)
  })

  it('returns both lists in chronological order', () => {
    const ordered = (xs: { start: string }[]) =>
      xs.every(
        (x, i) => i === 0 || new Date(xs[i - 1]!.start) <= new Date(x.start),
      )
    expect(ordered(adapted.sessions)).toBe(true)
    expect(ordered(adapted.commitments)).toBe(true)
  })

  it('covers the demo window', () => {
    expect(adapted.sessions[0]!.start.startsWith('2026-08')).toBe(true)
    expect(adapted.sessions.at(-1)!.start.startsWith('2026-09-27')).toBe(true)
  })

  // The point of the whole exercise: adapted output has to survive the
  // constraint evaluator the drag UI runs on every gesture frame.
  it('produces sessions evaluateSlot can score without blowing up', () => {
    const preferences: Preferences = {
      timezone: 'Europe/Berlin',
      weekday: { earliestStart: '06:00', latestEnd: '21:30' },
      weekend: { earliestStart: '07:00', latestEnd: '19:00' },
      maxSessionsPerWeek: 7,
      pinnedSessionIds: adapted.raceSessionId ? [adapted.raceSessionId] : [],
      voiceEnabled: true,
    }

    for (const session of adapted.sessions) {
      const result = evaluateSlot({
        session,
        proposedStart: new Date(session.start),
        commitments: adapted.commitments,
        otherSessions: adapted.sessions,
        preferences,
      })
      expect(Array.isArray(result.violations)).toBe(true)
      expect(typeof result.valid).toBe('boolean')
    }
  })
})
