/**
 * Calendar-day arithmetic shared by the screens and the grid.
 *
 * These were duplicated across the Today screen, the Week screen, WeekStrip
 * and WeekGrid. Day-boundary logic is exactly the kind of thing that must
 * behave identically everywhere, so it lives in one place.
 */

export const WEEKDAY_LONG = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const

/** Monday-first initials, indexed by Monday-first position. */
export const WEEKDAY_INITIAL = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const

export const WEEKDAY_SHORT = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'] as const

/**
 * Parse a date-only `YYYY-MM-DD` string as LOCAL midnight.
 *
 * `new Date('2026-09-27')` is specified to parse as UTC midnight, which is
 * 02:00 the same day in Berlin but 20:00 the *previous* day in New York. Every
 * date-only value in the contract (`raceDate`, `PlanWeek.startDate`) means a
 * calendar day, not an instant, so it has to be built locally.
 */
export function parseIsoDate(isoDate: string): Date {
  const [y, m, d] = isoDate.split('-').map(Number)
  return new Date(y!, (m ?? 1) - 1, d ?? 1)
}

/**
 * Format a date as `YYYY-MM-DD` in LOCAL time — the inverse of `parseIsoDate`.
 *
 * `toISOString().slice(0, 10)` is the obvious version and is wrong for the same
 * reason `parseIsoDate` exists: it converts to UTC first, so 00:30 in Berlin
 * formats as the previous day. `CoachRequest.today` decides which sessions the
 * planner is allowed to touch, so being a day out is not cosmetic.
 */
export function formatIsoDate(d: Date): string {
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${month}-${day}`
}

export const sameDay = (a: Date, b: Date): boolean =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate()

/** Monday-first position of a date within its week. Sunday is 6, not 0. */
export const mondayFirstIndex = (d: Date): number => (d.getDay() + 6) % 7

/** The seven days of the Monday-first week containing `d`, at local midnight. */
export function weekOf(d: Date): Date[] {
  const monday = new Date(d)
  monday.setDate(d.getDate() - mondayFirstIndex(d))
  monday.setHours(0, 0, 0, 0)
  return Array.from({ length: 7 }, (_, i) => {
    const day = new Date(monday)
    day.setDate(monday.getDate() + i)
    return day
  })
}

/** Index of `d` within `days`, or -1. */
export const dayIndexOf = (days: Date[], d: Date): number =>
  days.findIndex((day) => sameDay(day, d))
