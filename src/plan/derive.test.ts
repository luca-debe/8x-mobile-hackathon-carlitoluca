import type { Session } from '@/domain/contract'
import { adaptCalendar } from '@/integration/calendarAdapter'
import { buildDemoSeed } from '@/integration/demoScenario'
import type { BackendCalendar } from '@/integration/wire'
import fixture from '@/integration/__fixtures__/backendCalendar.json'
import {
  currentWeekOf,
  daysToRace,
  deriveWeeks,
  disciplineSplit,
  phaseFor,
  planProgress,
} from './derive'

const seed = buildDemoSeed(adaptCalendar(fixture as BackendCalendar))
const RACE_DATE = '2026-09-27'
const NOW = new Date('2026-08-01T13:14:00+02:00')

const weeks = deriveWeeks(seed.sessions, RACE_DATE)

const session = (over: Partial<Session> = {}): Session =>
  ({
    id: 's1',
    kind: 'SESSION',
    mobility: 'MOVABLE',
    title: 'Easy run',
    start: '2026-08-03T07:00:00+02:00',
    end: '2026-08-03T08:00:00+02:00',
    discipline: 'RUN',
    sessionType: 'EASY',
    status: 'PLANNED',
    durationMinutes: 60,
    distanceKm: 10,
    load: 40,
    goalContribution: 0.02,
    fidelity: 1,
    constraints: {
      minHoursFromHardSession: 12,
      requiresLocation: 'OUTDOOR',
      earliestStart: '06:00',
      latestEnd: '21:30',
      minDurationMinutes: 25,
    },
    description: '',
    completedFrom: null,
    ...over,
  }) as Session

describe('phaseFor', () => {
  it.each([
    [0, 'RACE'],
    [1, 'TAPER'],
    [2, 'TAPER'],
    [3, 'PEAK'],
    [5, 'PEAK'],
    [6, 'BUILD'],
    [9, 'BUILD'],
    [10, 'BASE'],
  ])('%i weeks out is %s', (weeksOut, expected) => {
    expect(phaseFor(weeksOut)).toBe(expected)
  })
})

describe('deriveWeeks', () => {
  it('returns nothing for an empty plan rather than a fabricated week', () => {
    expect(deriveWeeks([], RACE_DATE)).toEqual([])
  })

  it('groups the fixture into consecutive numbered weeks', () => {
    expect(weeks.length).toBeGreaterThan(1)
    expect(weeks.map((w) => w.weekNumber)).toEqual(
      weeks.map((_, i) => i + 1),
    )
  })

  it('starts every week on a Monday', () => {
    for (const w of weeks) {
      expect(new Date(`${w.startDate}T12:00:00`).getDay()).toBe(1)
    }
  })

  it('runs in chronological order', () => {
    const dates = weeks.map((w) => w.startDate)
    expect([...dates].sort()).toEqual(dates)
  })

  it('accounts for every session exactly once', () => {
    const ids = weeks.flatMap((w) => w.sessionIds)
    expect(ids).toHaveLength(seed.sessions.length)
    expect(new Set(ids).size).toBe(seed.sessions.length)
  })

  it('ends on race week', () => {
    expect(weeks.at(-1)!.phase).toBe('RACE')
  })

  it('tapers before the race', () => {
    expect(weeks.at(-2)!.phase).toBe('TAPER')
  })

  it('sums weekly distance from the sessions in that week', () => {
    const first = weeks[0]!
    const expected = seed.sessions
      .filter((s) => first.sessionIds.includes(s.id))
      .reduce((sum, s) => sum + (s.distanceKm ?? 0), 0)
    expect(first.targetDistanceKm).toBeCloseTo(expected, 1)
  })

  // The whole reason this module exists: completing work must move the bar.
  it('counts a completed session toward the week total', () => {
    const target = seed.sessions[0]!
    const before = deriveWeeks(seed.sessions, RACE_DATE)[0]!
    const after = deriveWeeks(
      seed.sessions.map((s) =>
        s.id === target.id ? { ...s, status: 'COMPLETED' as const } : s,
      ),
      RACE_DATE,
    )[0]!

    expect(after.completedSessions).toBe(before.completedSessions + 1)
    expect(after.completedDistanceKm).toBeCloseTo(
      before.completedDistanceKm + (target.distanceKm ?? 0),
      1,
    )
  })

  it('drops a skipped session out of the week target entirely', () => {
    const target = seed.sessions[0]!
    const before = deriveWeeks(seed.sessions, RACE_DATE)[0]!
    const after = deriveWeeks(
      seed.sessions.map((s) =>
        s.id === target.id ? { ...s, status: 'SKIPPED' as const } : s,
      ),
      RACE_DATE,
    )[0]!
    expect(after.targetSessions).toBe(before.targetSessions - 1)
  })

  it('treats a session with no distance as zero rather than NaN', () => {
    const [week] = deriveWeeks([session({ distanceKm: null })], RACE_DATE)
    expect(week!.targetDistanceKm).toBe(0)
  })
})

describe('currentWeekOf', () => {
  it('finds the week containing the demo date', () => {
    const current = currentWeekOf(weeks, NOW)
    expect(current).not.toBeNull()
    expect(current!.startDate).toBe('2026-07-27')
  })

  it('returns null for an empty plan', () => {
    expect(currentWeekOf([], NOW)).toBeNull()
  })

  it('falls forward to the next week when now lands in a gap', () => {
    const future = deriveWeeks(
      [session({ start: '2026-09-07T07:00:00+02:00', end: '2026-09-07T08:00:00+02:00' })],
      RACE_DATE,
    )
    expect(currentWeekOf(future, NOW)!.startDate).toBe('2026-09-07')
  })
})

describe('planProgress', () => {
  it('is between zero and one', () => {
    const p = planProgress(weeks, NOW)
    expect(p).toBeGreaterThan(0)
    expect(p).toBeLessThanOrEqual(1)
  })

  it('reaches one on race week', () => {
    expect(planProgress(weeks, new Date('2026-09-27T09:00:00+02:00'))).toBe(1)
  })

  it('is zero for an empty plan rather than dividing by zero', () => {
    expect(planProgress([], NOW)).toBe(0)
  })
})

describe('disciplineSplit', () => {
  it('separates runs from everything else', () => {
    const week = weeks[0]!
    const split = disciplineSplit(seed.sessions, week)
    expect(split.runTotal + split.otherTotal).toBe(week.targetSessions)
  })

  it('counts a completed run against the run tally only', () => {
    const week = weeks[0]!
    const firstRun = seed.sessions.find(
      (s) => week.sessionIds.includes(s.id) && s.discipline === 'RUN',
    )!
    const split = disciplineSplit(
      seed.sessions.map((s) =>
        s.id === firstRun.id ? { ...s, status: 'COMPLETED' as const } : s,
      ),
      week,
    )
    expect(split.runCompleted).toBe(1)
    expect(split.otherCompleted).toBe(0)
  })
})

describe('daysToRace', () => {
  it('counts whole days from the demo date to Berlin', () => {
    expect(daysToRace(RACE_DATE, NOW)).toBe(57)
  })

  it('is zero on race day rather than a fraction', () => {
    expect(daysToRace(RACE_DATE, new Date('2026-09-27T06:00:00+02:00'))).toBe(0)
  })

  it('never goes negative after the race', () => {
    expect(daysToRace(RACE_DATE, new Date('2026-10-05T09:00:00+02:00'))).toBe(0)
  })
})
