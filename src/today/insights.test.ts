import type { Goal, Insight, Session } from '@/domain/contract'
import { adaptCalendar } from '@/integration/calendarAdapter'
import { buildDemoSeed } from '@/integration/demoScenario'
import type { BackendCalendar } from '@/integration/wire'
import backendFixture from '@/integration/__fixtures__/backendCalendar.json'
import { deriveWeeks } from '@/plan/derive'
import { liveInsights } from './insights'

const NOW = new Date('2026-08-01T13:14:00+02:00')
const seed = buildDemoSeed(adaptCalendar(backendFixture as BackendCalendar))

const goal = (over: Partial<Goal> = {}): Goal => ({
  ...seed.goal,
  targetTimeSeconds: 11700,
  currentProjectedTimeSeconds: 11730,
  ...over,
})

const fixture: Insight[] = [
  {
    id: 'ins_projected',
    kind: 'PROJECTED_TIME',
    title: 'Projected finish',
    value: 'STALE',
    caption: 'STALE',
    progress: null,
    state: 'COMPROMISE',
    imageUrl: null,
  },
  {
    id: 'ins_week',
    kind: 'WEEK_COMPLETION',
    title: 'STALE',
    value: 'STALE',
    caption: 'STALE',
    progress: 0,
    state: 'ON_TRACK',
    imageUrl: null,
  },
  {
    id: 'ins_distance',
    kind: 'WEEKLY_DISTANCE',
    title: 'Total weekly distance',
    value: 'STALE',
    caption: 'STALE',
    progress: 0,
    state: 'ON_TRACK',
    imageUrl: null,
  },
  {
    id: 'ins_countdown',
    kind: 'RACE_COUNTDOWN',
    title: 'STALE',
    value: 'STALE',
    caption: 'STALE',
    progress: null,
    state: 'NEUTRAL',
    imageUrl: null,
  },
  {
    id: 'ins_split',
    kind: 'DISCIPLINE_SPLIT',
    title: 'STALE',
    value: 'STALE',
    caption: 'STALE',
    progress: 0,
    state: 'ON_TRACK',
    imageUrl: null,
  },
]

const build = (sessions: Session[] = seed.sessions, g: Goal = goal()) =>
  liveInsights(fixture, g, deriveWeeks(sessions, g.raceDate), sessions, NOW)

const card = (insights: Insight[], kind: Insight['kind']) =>
  insights.find((i) => i.kind === kind)!

// Every number on every card must be recomputed. A frozen literal reaching
// the screen is the failure this module exists to prevent.
it('leaves no placeholder value anywhere', () => {
  const result = build()
  for (const insight of result) {
    expect(insight.value).not.toBe('STALE')
    expect(insight.title).not.toBe('STALE')
    expect(insight.caption).not.toBe('STALE')
  }
})

it('preserves card identity and order', () => {
  expect(build().map((i) => i.id)).toEqual(fixture.map((i) => i.id))
})

describe('projected finish', () => {
  it('renders live plan state', () => {
    expect(card(build(), 'PROJECTED_TIME').value).toBe('3:15:30')
  })

  it('states how far over target it is', () => {
    expect(card(build(), 'PROJECTED_TIME').caption).toBe('Target 3:15:00 · 30s over')
  })

  it('reads as on target when it meets the goal', () => {
    const g = goal({ currentProjectedTimeSeconds: 11700 })
    expect(card(build(seed.sessions, g), 'PROJECTED_TIME').state).toBe('ON_TRACK')
    expect(card(build(seed.sessions, g), 'PROJECTED_TIME').caption).toBe(
      'Target 3:15:00 · on target',
    )
  })

  it('escalates to at risk once more than a minute over', () => {
    const g = goal({ currentProjectedTimeSeconds: 11955 })
    expect(card(build(seed.sessions, g), 'PROJECTED_TIME').state).toBe('AT_RISK')
  })
})

describe('week completion', () => {
  it('reports nothing done at the start of the block', () => {
    expect(card(build(), 'WEEK_COMPLETION').value).toMatch(/^0\/\d+$/)
  })

  // The regression that started all of this: completing a session did not
  // move the card, because the number came from a static fixture.
  it('moves when a session in the current week is completed', () => {
    const week = deriveWeeks(seed.sessions, seed.goal.raceDate)[0]!
    const target = week.sessionIds[0]!
    const after = build(
      seed.sessions.map((s) =>
        s.id === target ? { ...s, status: 'COMPLETED' as const } : s,
      ),
    )
    expect(card(after, 'WEEK_COMPLETION').value).toMatch(/^1\/\d+$/)
  })

  it('counts down the remaining sessions in words', () => {
    expect(card(build(), 'WEEK_COMPLETION').caption).toMatch(/\d+ sessions? remaining/)
  })

  it('titles itself with the live week number', () => {
    expect(card(build(), 'WEEK_COMPLETION').title).toMatch(/^Week \d+$/)
  })
})

describe('weekly distance', () => {
  it('renders completed over target kilometres', () => {
    expect(card(build(), 'WEEKLY_DISTANCE').value).toMatch(/^[\d.]+\/[\d.]+$/)
  })

  it('grows when a session with distance is completed', () => {
    const week = deriveWeeks(seed.sessions, seed.goal.raceDate)[0]!
    const withDistance = seed.sessions.find(
      (s) => week.sessionIds.includes(s.id) && (s.distanceKm ?? 0) > 0,
    )!
    const after = build(
      seed.sessions.map((s) =>
        s.id === withDistance.id ? { ...s, status: 'COMPLETED' as const } : s,
      ),
    )
    const [done] = card(after, 'WEEKLY_DISTANCE').value.split('/')
    expect(Number(done)).toBeCloseTo(withDistance.distanceKm!, 1)
  })
})

describe('race countdown', () => {
  it('counts the days to Berlin', () => {
    expect(card(build(), 'RACE_COUNTDOWN').value).toBe('57 days')
  })

  it('names the race', () => {
    expect(card(build(), 'RACE_COUNTDOWN').title).toBe('Berlin Marathon')
  })

  it('says Today on race day rather than "0 days"', () => {
    const result = liveInsights(
      fixture,
      goal(),
      deriveWeeks(seed.sessions, seed.goal.raceDate),
      seed.sessions,
      new Date('2026-09-27T07:00:00+02:00'),
    )
    expect(card(result, 'RACE_COUNTDOWN').value).toBe('Today')
  })
})

describe('discipline split', () => {
  it('breaks the week into runs and everything else', () => {
    expect(card(build(), 'DISCIPLINE_SPLIT').caption).toMatch(
      /^Run \d+\/\d+ · Other \d+\/\d+$/,
    )
  })
})

describe('an empty plan', () => {
  const empty = () => liveInsights(fixture, goal(), [], [], NOW)

  it('does not divide by zero or render NaN', () => {
    for (const insight of empty()) {
      expect(insight.value).not.toMatch(/NaN/)
      expect(insight.progress === null || Number.isFinite(insight.progress)).toBe(true)
    }
  })

  it('shows a dash rather than a fabricated zero for week cards', () => {
    expect(card(empty(), 'WEEK_COMPLETION').value).toBe('—')
  })

  it('still renders the projection, which does not depend on weeks', () => {
    expect(card(empty(), 'PROJECTED_TIME').value).toBe('3:15:30')
  })
})
