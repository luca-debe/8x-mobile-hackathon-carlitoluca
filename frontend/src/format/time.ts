/**
 * Display formatting.
 *
 * The backend never sends formatted strings — goal times arrive as integer
 * seconds and are formatted here. SPEC.md § API contract.
 */

const MONTHS = [
  'JANUARY',
  'FEBRUARY',
  'MARCH',
  'APRIL',
  'MAY',
  'JUNE',
  'JULY',
  'AUGUST',
  'SEPTEMBER',
  'OCTOBER',
  'NOVEMBER',
  'DECEMBER',
] as const

const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const

const WEEKDAYS = [
  'SUNDAY',
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
] as const

const WEEKDAYS_TITLE = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const

const pad = (n: number) => String(n).padStart(2, '0')

/** `5352` → `"1:29:12"`. Hours are never zero-padded; the rest always are. */
export function formatGoalTime(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  return `${hours}:${pad(minutes)}:${pad(seconds)}`
}

/**
 * Signed cost or saving, in minutes and seconds.
 *
 * Zero renders as "No change" rather than "+0:00" — a signed zero reads as a
 * cost at a glance, and the free-move scenario depends on this not
 * manufacturing drama. SPEC.md § mock scenario 3.
 */
export function formatDelta(deltaSeconds: number): string {
  if (deltaSeconds === 0) return 'No change'
  const sign = deltaSeconds > 0 ? '+' : '-'
  const abs = Math.abs(deltaSeconds)
  const minutes = Math.floor(abs / 60)
  const seconds = abs % 60
  return `${sign}${minutes}:${pad(seconds)}`
}

/** `75` → `"1h15m"`. Whole hours drop the minute component. */
export function formatDuration(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  if (hours === 0) return `${minutes}m`
  if (minutes === 0) return `${hours}h`
  return `${hours}h${pad(minutes)}m`
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())

const daysBetween = (from: Date, to: Date) =>
  Math.round((startOfDay(to).getTime() - startOfDay(from).getTime()) / 86_400_000)

/**
 * Calendar-day relative label. Deliberately compares calendar days rather
 * than elapsed hours, so 23:59 → 00:01 reads as "Tomorrow" and not "Today".
 */
export function formatRelativeDay(target: Date, now: Date): string {
  const delta = daysBetween(now, target)
  if (delta === 0) return 'Today'
  if (delta === 1) return 'Tomorrow'
  if (delta > 1 && delta < 7) return WEEKDAYS_TITLE[target.getDay()]!
  return `${target.getDate()} ${MONTHS_SHORT[target.getMonth()]}`
}

/** 24-hour, zero-padded. No meridiem anywhere in the product. */
export function formatClock(d: Date): string {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** A date-only contract value as a readable day. `"Sunday, 27 Sep 2026"`. */
export function formatRaceDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  const date = new Date(y!, (m ?? 1) - 1, d ?? 1)
  return `${WEEKDAYS_TITLE[date.getDay()]}, ${date.getDate()} ${MONTHS_SHORT[date.getMonth()]} ${date.getFullYear()}`
}

/** The uppercase line above the greeting. `"SATURDAY, 1 AUGUST"`. */
export function formatDateLine(d: Date): string {
  return `${WEEKDAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`
}
