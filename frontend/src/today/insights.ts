import type { Goal, Insight, PlanWeek, Session } from '@/domain/contract'
import { formatGoalTime } from '@/format/time'
import {
  currentWeekOf,
  daysToRace,
  disciplineSplit,
} from '@/plan/derive'
import { projectionStatus } from '@/plan/projection'

/**
 * Reconcile the fixture insight cards with live plan state.
 *
 * `mock/insights.json` supplies the cards' identity, order and titles; every
 * number on them is recomputed here. A card that renders a frozen literal is
 * worse than no card — the projected finish especially, since it is the one
 * number the whole product rests on.
 */

const secondsOver = (goal: Goal) =>
  goal.currentProjectedTimeSeconds - goal.targetTimeSeconds

function projectionCaption(goal: Goal): string {
  const over = secondsOver(goal)
  const target = `Target ${formatGoalTime(goal.targetTimeSeconds)}`
  if (over === 0) return `${target} · on target`
  if (over < 0) return `${target} · ${Math.abs(over)}s under`
  return `${target} · ${over}s over`
}

const projectionState = (goal: Goal): Insight['state'] =>
  projectionStatus(goal.currentProjectedTimeSeconds, goal.targetTimeSeconds)

/** Ratio guarded against an empty week, which would otherwise divide by zero. */
const ratio = (done: number, total: number) => (total > 0 ? done / total : 0)

function completionState(done: number, total: number): Insight['state'] {
  if (total === 0) return 'NEUTRAL'
  if (done >= total) return 'ON_TRACK'
  return done / total >= 0.5 ? 'ON_TRACK' : 'COMPROMISE'
}

export function liveInsights(
  fixture: Insight[],
  goal: Goal,
  weeks: PlanWeek[],
  sessions: Session[],
  now: Date,
): Insight[] {
  const week = currentWeekOf(weeks, now)

  return fixture.map((insight): Insight => {
    switch (insight.kind) {
      case 'PROJECTED_TIME':
        return {
          ...insight,
          value: formatGoalTime(goal.currentProjectedTimeSeconds),
          caption: projectionCaption(goal),
          state: projectionState(goal),
        }

      case 'WEEK_COMPLETION': {
        if (!week) return { ...insight, value: '—', caption: null, progress: null }
        const remaining = week.targetSessions - week.completedSessions
        return {
          ...insight,
          title: `Week ${week.weekNumber}`,
          value: `${week.completedSessions}/${week.targetSessions}`,
          caption:
            remaining === 0
              ? 'All sessions done'
              : `${remaining} session${remaining === 1 ? '' : 's'} remaining`,
          progress: ratio(week.completedSessions, week.targetSessions),
          state: completionState(week.completedSessions, week.targetSessions),
        }
      }

      case 'WEEKLY_DISTANCE': {
        if (!week) return { ...insight, value: '—', caption: null, progress: null }
        return {
          ...insight,
          value: `${week.completedDistanceKm}/${week.targetDistanceKm}`,
          caption: 'km',
          progress: ratio(week.completedDistanceKm, week.targetDistanceKm),
          state: completionState(week.completedDistanceKm, week.targetDistanceKm),
        }
      }

      case 'RACE_COUNTDOWN': {
        const days = daysToRace(goal.raceDate, now)
        return {
          ...insight,
          title: goal.raceName,
          value: days === 0 ? 'Today' : `${days} days`,
          caption: goal.raceDate,
          progress: null,
          state: 'NEUTRAL',
        }
      }

      case 'DISCIPLINE_SPLIT': {
        if (!week) return { ...insight, value: '—', caption: null, progress: null }
        const split = disciplineSplit(sessions, week)
        return {
          ...insight,
          title: `Week ${week.weekNumber} split`,
          value: `${week.completedSessions}/${week.targetSessions}`,
          caption: `Run ${split.runCompleted}/${split.runTotal} · Other ${split.otherCompleted}/${split.otherTotal}`,
          progress: ratio(week.completedSessions, week.targetSessions),
          state: completionState(week.completedSessions, week.targetSessions),
        }
      }
    }
  })
}
