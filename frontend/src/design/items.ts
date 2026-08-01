import type { CalendarItem, Commitment, Session } from '@/domain/contract'
import { color } from './tokens'

/**
 * How a calendar item presents itself.
 *
 * The hero card and the upcoming list both need a colour, a kind label and a
 * sub-line for the same item, and the two must never disagree — a session
 * rendered blue in one place and grey in the other would quietly undermine the
 * whole fixed-vs-movable distinction the product rests on.
 */

const SESSION_ROLE: Record<Session['sessionType'], string> = {
  LONG_RUN: 'Long Run',
  TEMPO: 'Tempo',
  INTERVALS: 'Intervals',
  EASY: 'Easy',
  RECOVERY: 'Recovery',
  STEADY: 'Steady',
  RACE_PACE: 'Race Pace',
  STRENGTH: 'Strength',
  MOBILITY: 'Mobility',
  SIMULATION: 'Simulation',
  RACE: 'Race Day',
  REST: 'Rest',
}

const SOURCE_LABEL: Record<Commitment['source'], string> = {
  WORK: 'Work',
  PERSONAL: 'Personal',
}

/** Discipline colour for sessions, source colour for commitments. */
export function itemTint(item: CalendarItem, conflicted = false): string {
  if (conflicted) return color.state.atRisk
  return item.kind === 'SESSION'
    ? color.discipline[item.discipline]
    : color.source[item.source]
}

/** The chip label: the session's role in the plan, or where the item came from. */
export function itemKindLabel(item: CalendarItem): string {
  return item.kind === 'SESSION'
    ? SESSION_ROLE[item.sessionType]
    : SOURCE_LABEL[item.source]
}

/**
 * One line of supporting detail, or nothing.
 *
 * Returns null rather than filler when there is nothing to add: a commitment
 * titled "Work" does not need a second line reading "Work", and a row that
 * restates its own title trains the eye to stop reading second lines.
 */
export function itemSubtitle(item: CalendarItem): string | null {
  if (item.kind === 'SESSION') {
    const role = SESSION_ROLE[item.sessionType]
    const distance = item.distanceKm !== null ? `${item.distanceKm} km` : null
    // "Long run · Long Run · 20 km" — the title usually already names the role.
    if (item.title.toLowerCase().includes(role.toLowerCase())) return distance ?? role
    return distance ? `${role} · ${distance}` : role
  }
  if (item.location) return item.location
  if (item.attendeeCount !== null) {
    return `${item.attendeeCount} attendee${item.attendeeCount === 1 ? '' : 's'}`
  }
  return null
}
