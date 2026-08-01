import type { PlanPhase, PlanWeek, Session } from '@/domain/contract'
import { parseIsoDate, weekOf } from '@/format/dates'

/**
 * Plan structure derived from live sessions.
 *
 * The backend sends a flat list of events with no week or phase structure, and
 * the UI needs both. Deriving them here means completing or moving a session
 * actually moves the week bar and the periodization list, instead of them
 * rendering frozen numbers from a fixture.
 *
 * Pure. No clock of its own — callers pass `now`.
 */

const DAY_MS = 86_400_000
const WEEK_MS = 7 * DAY_MS

const isCounted = (s: Session) => s.status !== 'SKIPPED'
const isDone = (s: Session) => s.status === 'COMPLETED'

const isoDate = (d: Date): string => {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/**
 * Phase by distance from race day. A marathon block tapers over the final
 * fortnight, peaks in the month before that, and builds ahead of it.
 */
export function phaseFor(weeksToRace: number): PlanPhase {
  if (weeksToRace <= 0) return 'RACE'
  if (weeksToRace <= 2) return 'TAPER'
  if (weeksToRace <= 5) return 'PEAK'
  if (weeksToRace <= 9) return 'BUILD'
  return 'BASE'
}

/**
 * Group sessions into Monday-first weeks, numbered from the first week that
 * contains a session. Weeks with no sessions are skipped rather than
 * fabricated — an empty row in the periodization list is a lie about the plan.
 */
export function deriveWeeks(sessions: Session[], raceDate: string): PlanWeek[] {
  if (sessions.length === 0) return []

  const raceMonday = weekOf(parseIsoDate(raceDate))[0]!.getTime()

  const buckets = new Map<number, Session[]>()
  for (const session of sessions) {
    const monday = weekOf(new Date(session.start))[0]!.getTime()
    const bucket = buckets.get(monday)
    if (bucket) bucket.push(session)
    else buckets.set(monday, [session])
  }

  return [...buckets.entries()]
    .sort(([a], [b]) => a - b)
    .map(([monday, weekSessions], index) => {
      const counted = weekSessions.filter(isCounted)
      const weeksToRace = Math.round((raceMonday - monday) / WEEK_MS)

      return {
        weekNumber: index + 1,
        phase: phaseFor(weeksToRace),
        startDate: isoDate(new Date(monday)),
        endDate: isoDate(new Date(monday + 6 * DAY_MS)),
        targetSessions: counted.length,
        targetDistanceKm: round1(
          counted.reduce((sum, s) => sum + (s.distanceKm ?? 0), 0),
        ),
        completedSessions: counted.filter(isDone).length,
        completedDistanceKm: round1(
          counted.filter(isDone).reduce((sum, s) => sum + (s.distanceKm ?? 0), 0),
        ),
        sessionIds: weekSessions.map((s) => s.id),
      }
    })
}

const round1 = (n: number) => Math.round(n * 10) / 10

/** The week containing `now`, or the nearest upcoming one if `now` is a gap. */
export function currentWeekOf(weeks: PlanWeek[], now: Date): PlanWeek | null {
  if (weeks.length === 0) return null
  const monday = isoDate(weekOf(now)[0]!)
  return (
    weeks.find((w) => w.startDate === monday) ??
    weeks.find((w) => w.startDate > monday) ??
    weeks.at(-1)!
  )
}

/** 0..1 through the plan, by week position. Drives the header goal ring. */
export function planProgress(weeks: PlanWeek[], now: Date): number {
  const current = currentWeekOf(weeks, now)
  if (!current || weeks.length === 0) return 0
  return current.weekNumber / weeks.length
}

export interface DisciplineSplit {
  runCompleted: number
  runTotal: number
  otherCompleted: number
  otherTotal: number
}

export function disciplineSplit(sessions: Session[], week: PlanWeek): DisciplineSplit {
  const inWeek = sessions.filter((s) => week.sessionIds.includes(s.id)).filter(isCounted)
  const runs = inWeek.filter((s) => s.discipline === 'RUN')
  const others = inWeek.filter((s) => s.discipline !== 'RUN')
  return {
    runCompleted: runs.filter(isDone).length,
    runTotal: runs.length,
    otherCompleted: others.filter(isDone).length,
    otherTotal: others.length,
  }
}

/** Whole days from `now` to race day, never negative. */
export function daysToRace(raceDate: string, now: Date): number {
  const race = parseIsoDate(raceDate).getTime()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  return Math.max(0, Math.round((race - today) / DAY_MS))
}
