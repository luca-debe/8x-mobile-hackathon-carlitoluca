import type { CalendarItem, Commitment, Session } from '@/domain/contract'
import { WEEKDAY_LONG, sameDay } from '@/format/dates'
import { isHardSession } from '@/plan/constraints'

/**
 * What goes in the Next Up slot. SPEC.md § Screen anatomy — Today.
 *
 * The Today screen answers exactly one question: what now? This function is
 * that answer, and deliberately returns one item rather than a list.
 */

const HOUR_MS = 3_600_000

/** An item starting within this window gets a countdown. Story 19. */
const IMMINENT_MS = 2 * HOUR_MS

const SESSION_TYPE_LABEL: Record<Session['sessionType'], string> = {
  LONG_RUN: 'long run',
  TEMPO: 'tempo run',
  INTERVALS: 'interval session',
  EASY: 'easy run',
  RECOVERY: 'recovery run',
  STEADY: 'steady run',
  RACE_PACE: 'race-pace run',
  STRENGTH: 'strength session',
  MOBILITY: 'mobility session',
  SIMULATION: 'simulation',
  RACE: 'race',
  REST: 'rest',
}

export interface UpcomingItem {
  item: CalendarItem
  start: Date
  /** The session is in conflict and the card becomes the resolution entry point. */
  conflicted: boolean
  /** Starts within two hours — the card shows a countdown. */
  imminent: boolean
}

export type NextUp =
  | { kind: 'REST'; reason: string; next: UpcomingItem | null }
  | { kind: 'DONE'; completed: number; total: number; next: UpcomingItem | null }
  | { kind: 'ITEM'; next: UpcomingItem }

export interface SelectNextUpInput {
  now: Date
  sessions: Session[]
  commitments: Commitment[]
}

const isOpen = (s: Session) => s.status !== 'COMPLETED' && s.status !== 'SKIPPED'

function toUpcoming(item: CalendarItem, now: Date): UpcomingItem {
  const start = new Date(item.start)
  return {
    item,
    start,
    conflicted: item.kind === 'SESSION' && item.status === 'IN_CONFLICT',
    imminent: start.getTime() - now.getTime() <= IMMINENT_MS,
  }
}

/**
 * Factual rest-day copy, stating the plan reason rather than offering
 * reassurance. SPEC.md § Copy rules.
 */
function restReason(now: Date, sessions: Session[]): string {
  const nextHard = sessions
    .filter(isOpen)
    .filter(isHardSession)
    .map((s) => ({ s, start: new Date(s.start) }))
    .filter(({ start }) => start.getTime() > now.getTime())
    .sort((a, b) => a.start.getTime() - b.start.getTime())[0]

  if (!nextHard) return 'Rest. No hard session scheduled.'

  const hours = Math.round((nextHard.start.getTime() - now.getTime()) / HOUR_MS)
  const day = WEEKDAY_LONG[nextHard.start.getDay()]!
  const label = SESSION_TYPE_LABEL[nextHard.s.sessionType]
  return `Rest. ${hours}h before ${day}’s ${label}.`
}

export function selectNextUp(input: SelectNextUpInput): NextUp {
  const { now, sessions, commitments } = input
  const nowMs = now.getTime()

  const candidates: CalendarItem[] = [...sessions.filter(isOpen), ...commitments]

  const next =
    candidates
      .map((item) => toUpcoming(item, now))
      .filter(({ start }) => start.getTime() > nowMs)
      .sort((a, b) => a.start.getTime() - b.start.getTime())[0] ?? null

  const todaysSessions = sessions.filter((s) => sameDay(new Date(s.start), now))

  // A day with no session on it at all is a rest day. A day whose sessions are
  // all finished is a done day. The distinction matters: one is the plan
  // working as designed, the other is the plan completed.
  if (todaysSessions.length === 0) {
    return { kind: 'REST', reason: restReason(now, sessions), next }
  }

  const remainingToday = todaysSessions.filter(isOpen)
  if (remainingToday.length === 0) {
    return {
      kind: 'DONE',
      completed: todaysSessions.filter((s) => s.status === 'COMPLETED').length,
      total: todaysSessions.length,
      next,
    }
  }

  if (!next) {
    return {
      kind: 'DONE',
      completed: todaysSessions.filter((s) => s.status === 'COMPLETED').length,
      total: todaysSessions.length,
      next: null,
    }
  }

  return { kind: 'ITEM', next }
}
