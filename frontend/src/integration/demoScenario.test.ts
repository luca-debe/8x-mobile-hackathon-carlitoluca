import { evaluateSlot } from '@/plan/constraints'
import { adaptCalendar } from './calendarAdapter'
import { DEMO_CONFLICTS, buildDemoSeed } from './demoScenario'
import type { BackendCalendar } from '@shared/wire'
import fixture from './__fixtures__/backendCalendar.json'

const adapted = adaptCalendar(fixture as BackendCalendar)
const seed = buildDemoSeed(adapted)

const session = (id: string) => seed.sessions.find((s) => s.id === id)

describe('buildDemoSeed', () => {
  it('keeps every session from the adapted plan', () => {
    expect(seed.sessions).toHaveLength(adapted.sessions.length)
  })

  it('adds the injected commitments to the real ones', () => {
    expect(seed.commitments).toHaveLength(adapted.commitments.length + 3)
  })

  it('leaves the commitments in chronological order', () => {
    const ordered = seed.commitments.every(
      (c, i) =>
        i === 0 ||
        new Date(seed.commitments[i - 1]!.start) <= new Date(c.start),
    )
    expect(ordered).toBe(true)
  })

  it('opens slightly behind target so a resolution has something to claw back', () => {
    expect(seed.goal.currentProjectedTimeSeconds).toBe(seed.goal.targetTimeSeconds + 30)
  })

  it('pins the race so it can never be rescheduled', () => {
    expect(seed.preferences.pinnedSessionIds).toEqual([adapted.raceSessionId])
  })
})

describe('the three demo conflicts', () => {
  it.each(Object.entries(DEMO_CONFLICTS))(
    'marks the %s session in conflict',
    (_name, id) => {
      expect(session(id)?.status).toBe('IN_CONFLICT')
    },
  )

  it('references sessions that actually exist in the backend fixture', () => {
    for (const id of Object.values(DEMO_CONFLICTS)) {
      expect(session(id)).toBeDefined()
    }
  })

  it('marks nothing else in conflict', () => {
    const conflicted = seed.sessions.filter((s) => s.status === 'IN_CONFLICT')
    expect(conflicted).toHaveLength(3)
  })

  /**
   * The whole point of the injection. If a session is flagged IN_CONFLICT but
   * does not actually collide with anything, the Resolve button opens a sheet
   * describing a problem the calendar does not have.
   */
  it.each(Object.entries(DEMO_CONFLICTS))(
    'the %s session genuinely overlaps a fixed commitment',
    (_name, id) => {
      const target = session(id)!
      const result = evaluateSlot({
        session: target,
        proposedStart: new Date(target.start),
        commitments: seed.commitments,
        otherSessions: seed.sessions,
        preferences: seed.preferences,
      })
      expect(result.violations).toContain('OVERLAPS_COMMITMENT')
    },
  )

  it('leaves the rest of the plan schedulable where it stands', () => {
    // A plan riddled with incidental violations would make every drag look
    // broken, so everything not deliberately in conflict must sit clean.
    const clean = seed.sessions.filter((s) => s.status !== 'IN_CONFLICT')
    const offenders = clean.filter((s) => {
      const { violations } = evaluateSlot({
        session: s,
        proposedStart: new Date(s.start),
        commitments: seed.commitments,
        otherSessions: seed.sessions,
        preferences: seed.preferences,
      })
      return violations.includes('OVERLAPS_COMMITMENT')
    })
    expect(offenders.map((s) => s.id)).toEqual([])
  })
})
