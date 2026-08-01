import type { Goal, Insight } from '@/domain/contract'
import { formatGoalTime } from '@/format/time'
import { projectionStatus } from '@/plan/projection'

/**
 * Reconcile the fixture insight cards with live plan state.
 *
 * `mock/insights.json` is a static snapshot. The projected-finish card is the
 * one number the whole product rests on, so it must never be served stale — a
 * resolution that changes the projection has to change this card in the same
 * frame. Everything else passes through untouched.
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

export function liveInsights(fixture: Insight[], goal: Goal): Insight[] {
  return fixture.map((insight) =>
    insight.kind === 'PROJECTED_TIME'
      ? {
          ...insight,
          value: formatGoalTime(goal.currentProjectedTimeSeconds),
          caption: projectionCaption(goal),
          state: projectionState(goal),
        }
      : insight,
  )
}
