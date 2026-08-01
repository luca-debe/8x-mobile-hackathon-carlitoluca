import type { Commitment, Session } from '@/domain/contract'
import { selectNextUp } from './nextUp'

const session = (over: Partial<Session> = {}): Session => ({
  id: 'ses_long',
  kind: 'SESSION',
  mobility: 'MOVABLE',
  title: '16.2km Long Run',
  start: '2026-08-02T08:00:00+02:00',
  end: '2026-08-02T09:20:00+02:00',
  discipline: 'RUN',
  sessionType: 'LONG_RUN',
  status: 'PLANNED',
  durationMinutes: 80,
  distanceKm: 16.2,
  load: 95,
  goalContribution: 0.08,
  fidelity: 1,
  constraints: {
    minHoursFromHardSession: 24,
    requiresLocation: 'OUTDOOR',
    earliestStart: '07:30',
    latestEnd: '19:00',
    minDurationMinutes: 60,
  },
  description: 'Steady aerobic.',
  completedFrom: null,
  ...over,
})

const commitment = (over: Partial<Commitment> = {}): Commitment => ({
  id: 'evt_brunch',
  kind: 'COMMITMENT',
  mobility: 'FIXED',
  title: 'Brunch — Mira & Jonas',
  start: '2026-08-01T11:00:00+02:00',
  end: '2026-08-01T13:00:00+02:00',
  source: 'PERSONAL',
  location: 'Café Kotti',
  isAllDay: false,
  attendeeCount: 3,
  ...over,
})

const SATURDAY_AFTERNOON = new Date('2026-08-01T13:14:00+02:00')

describe('selectNextUp', () => {
  it('returns the rest state when today has no session at all', () => {
    const result = selectNextUp({
      now: SATURDAY_AFTERNOON,
      sessions: [session()],
      commitments: [],
    })
    expect(result.kind).toBe('REST')
  })

  it('states the rest reason in plan terms, referencing the next hard session', () => {
    const result = selectNextUp({
      now: SATURDAY_AFTERNOON,
      sessions: [session()],
      commitments: [],
    })
    if (result.kind !== 'REST') throw new Error('expected REST')
    expect(result.reason).toBe('Rest. 19h before Sunday’s long run.')
  })

  // SPEC.md § Copy rules — this is the exact sentence the research says users hate.
  it('never uses encouraging rest-day copy', () => {
    const result = selectNextUp({
      now: SATURDAY_AFTERNOON,
      sessions: [session()],
      commitments: [],
    })
    if (result.kind !== 'REST') throw new Error('expected REST')
    expect(result.reason).not.toMatch(/!/)
    expect(result.reason.toLowerCase()).not.toMatch(/gift|enjoy|fuels|kind to yourself/)
  })

  it('still surfaces the next upcoming item alongside the rest state', () => {
    const result = selectNextUp({
      now: SATURDAY_AFTERNOON,
      sessions: [session()],
      commitments: [],
    })
    expect(result.next?.item.id).toBe('ses_long')
  })

  it('picks the chronologically nearest future item when today has a session', () => {
    const todaySession = session({
      id: 'ses_today',
      start: '2026-08-01T18:00:00+02:00',
      end: '2026-08-01T19:00:00+02:00',
    })
    const result = selectNextUp({
      now: SATURDAY_AFTERNOON,
      sessions: [todaySession, session()],
      commitments: [],
    })
    expect(result.kind).toBe('ITEM')
    expect(result.next?.item.id).toBe('ses_today')
  })

  it('picks a commitment over a later session when the commitment comes first', () => {
    const todaySession = session({
      id: 'ses_today',
      start: '2026-08-01T18:00:00+02:00',
      end: '2026-08-01T19:00:00+02:00',
    })
    const meeting = commitment({
      id: 'evt_call',
      start: '2026-08-01T15:00:00+02:00',
      end: '2026-08-01T15:30:00+02:00',
    })
    const result = selectNextUp({
      now: SATURDAY_AFTERNOON,
      sessions: [todaySession],
      commitments: [meeting],
    })
    expect(result.next?.item.id).toBe('evt_call')
  })

  it('ignores items that have already started', () => {
    const result = selectNextUp({
      now: SATURDAY_AFTERNOON,
      sessions: [session()],
      commitments: [commitment()], // brunch ended at 13:00
    })
    expect(result.next?.item.id).toBe('ses_long')
  })

  it('ignores completed sessions when choosing what is next', () => {
    const done = session({
      id: 'ses_done',
      status: 'COMPLETED',
      start: '2026-08-01T18:00:00+02:00',
      end: '2026-08-01T19:00:00+02:00',
    })
    const result = selectNextUp({
      now: SATURDAY_AFTERNOON,
      sessions: [done, session()],
      commitments: [],
    })
    expect(result.next?.item.id).toBe('ses_long')
  })

  it('reports the done state when today had sessions and all are finished', () => {
    const done = session({
      id: 'ses_done',
      status: 'COMPLETED',
      start: '2026-08-01T09:00:00+02:00',
      end: '2026-08-01T10:00:00+02:00',
    })
    const result = selectNextUp({
      now: SATURDAY_AFTERNOON,
      sessions: [done],
      commitments: [],
    })
    expect(result.kind).toBe('DONE')
    if (result.kind !== 'DONE') throw new Error('expected DONE')
    expect(result.completed).toBe(1)
    expect(result.total).toBe(1)
  })

  it('flags the next item as conflicted when the session is in conflict', () => {
    const conflicted = session({
      id: 'ses_tempo',
      status: 'IN_CONFLICT',
      start: '2026-08-01T19:00:00+02:00',
      end: '2026-08-01T20:15:00+02:00',
    })
    const result = selectNextUp({
      now: SATURDAY_AFTERNOON,
      sessions: [conflicted],
      commitments: [],
    })
    expect(result.next?.conflicted).toBe(true)
  })

  it('marks an item starting within two hours as imminent', () => {
    const soon = session({
      id: 'ses_soon',
      start: '2026-08-01T14:30:00+02:00',
      end: '2026-08-01T15:30:00+02:00',
    })
    const result = selectNextUp({
      now: SATURDAY_AFTERNOON,
      sessions: [soon],
      commitments: [],
    })
    expect(result.next?.imminent).toBe(true)
  })

  it('does not mark a next-day item as imminent', () => {
    const result = selectNextUp({
      now: SATURDAY_AFTERNOON,
      sessions: [session()],
      commitments: [],
    })
    expect(result.next?.imminent).toBe(false)
  })

  it('treats a fully empty plan as rest rather than as a completed day', () => {
    // DONE means "you had work today and finished it". Nothing scheduled at
    // all is a rest day, and claiming completion would be a lie.
    const result = selectNextUp({ now: SATURDAY_AFTERNOON, sessions: [], commitments: [] })
    expect(result.kind).toBe('REST')
    expect(result.next).toBeNull()
  })

  it('falls back to a plain rest reason when no hard session is scheduled', () => {
    const result = selectNextUp({ now: SATURDAY_AFTERNOON, sessions: [], commitments: [] })
    if (result.kind !== 'REST') throw new Error('expected REST')
    expect(result.reason).toBe('Rest. No hard session scheduled.')
  })
})
