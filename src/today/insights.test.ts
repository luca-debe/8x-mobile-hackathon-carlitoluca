import type { Goal, Insight } from '@/domain/contract'
import { liveInsights } from './insights'

const goal = (projected: number): Goal => ({
  id: 'goal',
  raceType: 'HYROX',
  raceName: 'HYROX Berlin',
  raceDate: '2026-09-27',
  targetTimeSeconds: 5340,
  currentProjectedTimeSeconds: projected,
  confidence: 0.74,
  skipBudgetRemaining: 3,
})

const fixture: Insight[] = [
  {
    id: 'ins_projected',
    kind: 'PROJECTED_TIME',
    title: 'Projected finish',
    value: '1:29:12',
    caption: 'Target 1:29:00 · 12s over',
    progress: null,
    state: 'COMPROMISE',
    imageUrl: null,
  },
  {
    id: 'ins_week',
    kind: 'WEEK_COMPLETION',
    title: 'Week 12',
    value: '5/6',
    caption: 'Long run remaining',
    progress: 0.833,
    state: 'ON_TRACK',
    imageUrl: null,
  },
]

const projection = (insights: Insight[]) =>
  insights.find((i) => i.kind === 'PROJECTED_TIME')!

describe('liveInsights', () => {
  it('replaces the stale projected finish with live plan state', () => {
    // Regression: resolving a conflict moved the goal to 1:29:32 while the
    // card kept rendering the fixture's 1:29:12.
    const result = liveInsights(fixture, goal(5372))
    expect(projection(result).value).toBe('1:29:32')
  })

  it('restates how far over target the live projection is', () => {
    const result = liveInsights(fixture, goal(5372))
    expect(projection(result).caption).toBe('Target 1:29:00 · 32s over')
  })

  it('reads as on track when the projection meets the target', () => {
    const result = liveInsights(fixture, goal(5340))
    expect(projection(result).state).toBe('ON_TRACK')
    expect(projection(result).caption).toBe('Target 1:29:00 · on target')
  })

  it('reads as on track when the projection beats the target', () => {
    const result = liveInsights(fixture, goal(5300))
    expect(projection(result).state).toBe('ON_TRACK')
    expect(projection(result).caption).toBe('Target 1:29:00 · 40s under')
  })

  it('reads as a compromise when slightly over', () => {
    expect(projection(liveInsights(fixture, goal(5372))).state).toBe('COMPROMISE')
  })

  it('escalates to at risk once more than a minute over target', () => {
    expect(projection(liveInsights(fixture, goal(5480))).state).toBe('AT_RISK')
  })

  it('leaves every other card untouched', () => {
    const result = liveInsights(fixture, goal(5480))
    expect(result.find((i) => i.kind === 'WEEK_COMPLETION')).toEqual(fixture[1])
  })

  it('preserves card order', () => {
    const result = liveInsights(fixture, goal(5372))
    expect(result.map((i) => i.id)).toEqual(['ins_projected', 'ins_week'])
  })
})
