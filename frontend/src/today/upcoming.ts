import type { CalendarItem, Commitment, Session } from '@/domain/contract'

/**
 * What comes after the Next Up card.
 *
 * The hero answers "what now?" and deliberately shows one item. This answers
 * the follow-up question — "and then?" — as optional reading further down the
 * screen. It is a projection of state the screen already has, not a second
 * source of truth: the same open-session rule as `selectNextUp`, the same
 * chronological order, minus whatever the hero is already showing.
 */

export interface UpcomingEntry {
  item: CalendarItem
  start: Date
  end: Date
  /** Session is in conflict — the row carries the at-risk mark. */
  conflicted: boolean
}

export interface UpcomingInput {
  now: Date
  sessions: Session[]
  commitments: Commitment[]
  /** The item in the hero card. Never repeated in the list. */
  excludeId?: string | null
  /** Rows to return. Beyond a handful this stops being a glance. */
  limit?: number
}

const isOpen = (s: Session) => s.status !== 'COMPLETED' && s.status !== 'SKIPPED'

export function upcomingItems({
  now,
  sessions,
  commitments,
  excludeId = null,
  limit = 5,
}: UpcomingInput): UpcomingEntry[] {
  const nowMs = now.getTime()
  const candidates: CalendarItem[] = [...sessions.filter(isOpen), ...commitments]

  return candidates
    .filter((item) => item.id !== excludeId)
    .map((item) => ({
      item,
      start: new Date(item.start),
      end: new Date(item.end),
      conflicted: item.kind === 'SESSION' && item.status === 'IN_CONFLICT',
    }))
    .filter(({ start }) => start.getTime() > nowMs)
    .sort((a, b) => a.start.getTime() - b.start.getTime())
    .slice(0, limit)
}
