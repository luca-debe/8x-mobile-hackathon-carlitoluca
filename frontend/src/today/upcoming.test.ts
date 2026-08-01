import type { Commitment, Session } from '@/domain/contract'
import { upcomingItems } from './upcoming'

const session = (over: Partial<Session> = {}): Session => ({
  id: 'ses_long',
  kind: 'SESSION',
  mobility: 'MOVABLE',
  title: '20km Long Run',
  start: '2026-08-02T07:00:00+02:00',
  end: '2026-08-02T08:50:00+02:00',
  discipline: 'RUN',
  sessionType: 'LONG_RUN',
  status: 'PLANNED',
  durationMinutes: 110,
  distanceKm: 20,
  load: 95,
  goalContribution: 0.08,
  fidelity: 1,
  constraints: {
    minHoursFromHardSession: 24,
    requiresLocation: 'OUTDOOR',
    earliestStart: '06:30',
    latestEnd: '19:00',
    minDurationMinutes: 60,
  },
  description: 'Steady aerobic.',
  completedFrom: null,
  ...over,
})

const commitment = (over: Partial<Commitment> = {}): Commitment => ({
  id: 'evt_social',
  kind: 'COMMITMENT',
  mobility: 'FIXED',
  title: 'Saturday social event',
  start: '2026-08-01T18:30:00+02:00',
  end: '2026-08-01T22:30:00+02:00',
  source: 'PERSONAL',
  location: null,
  isAllDay: false,
  attendeeCount: null,
  ...over,
})

const SATURDAY_AFTERNOON = new Date('2026-08-01T13:14:00+02:00')

describe('upcomingItems', () => {
  it('returns sessions and commitments interleaved in chronological order', () => {
    const result = upcomingItems({
      now: SATURDAY_AFTERNOON,
      sessions: [session()],
      commitments: [commitment()],
    })

    expect(result.map((e) => e.item.id)).toEqual(['evt_social', 'ses_long'])
  })

  it('omits anything already in the past', () => {
    const result = upcomingItems({
      now: SATURDAY_AFTERNOON,
      sessions: [],
      commitments: [
        commitment({ id: 'evt_brunch', start: '2026-08-01T11:00:00+02:00' }),
        commitment(),
      ],
    })

    expect(result.map((e) => e.item.id)).toEqual(['evt_social'])
  })

  it('omits the item the hero card is already showing', () => {
    const result = upcomingItems({
      now: SATURDAY_AFTERNOON,
      sessions: [session()],
      commitments: [commitment()],
      excludeId: 'evt_social',
    })

    expect(result.map((e) => e.item.id)).toEqual(['ses_long'])
  })

  it('omits completed and skipped sessions, matching the Next Up rule', () => {
    const result = upcomingItems({
      now: SATURDAY_AFTERNOON,
      sessions: [
        session({ id: 'ses_done', status: 'COMPLETED' }),
        session({ id: 'ses_skipped', status: 'SKIPPED' }),
        session(),
      ],
      commitments: [],
    })

    expect(result.map((e) => e.item.id)).toEqual(['ses_long'])
  })

  it('marks a session in conflict so the row can carry the at-risk mark', () => {
    const result = upcomingItems({
      now: SATURDAY_AFTERNOON,
      sessions: [session({ status: 'IN_CONFLICT' })],
      commitments: [],
    })

    expect(result[0]?.conflicted).toBe(true)
  })

  it('caps the list at the requested limit', () => {
    const result = upcomingItems({
      now: SATURDAY_AFTERNOON,
      sessions: [
        session({ id: 'a', start: '2026-08-02T07:00:00+02:00' }),
        session({ id: 'b', start: '2026-08-03T07:00:00+02:00' }),
        session({ id: 'c', start: '2026-08-04T07:00:00+02:00' }),
      ],
      commitments: [],
      limit: 2,
    })

    expect(result.map((e) => e.item.id)).toEqual(['a', 'b'])
  })
})
