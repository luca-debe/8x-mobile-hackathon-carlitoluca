/**
 * What the backend actually emits today.
 *
 * This is NOT the contract. `src/domain/contract.ts` is the shape the app is
 * built on and the shape both sides are converging toward; this file describes
 * `backend/fixtures/calendar.json` as it exists right now, so the gap between
 * the two is written down rather than smeared through the UI.
 *
 * It should shrink over time. When the backend emits the contract directly,
 * delete it.
 *
 * MOVES TO `shared/wire.ts` during the repo restructure — this directory
 * becomes `frontend/src/`, and the wire format belongs to neither half.
 *
 * Divergences from the contract, as of Carlo's `backend-setup-carlo` branch:
 *   - `startTime`/`endTime`          vs `start`/`end`
 *   - `calendar` discriminator       vs `kind` + `mobility`
 *   - `goalTime: "03:15:00"`         vs `targetTimeSeconds: 11700`
 *   - `distance: "20 km"`            vs `distanceKm: 20`
 *   - no `constraints`, `load`, or `goalContribution` at all
 */

/** `work` and `personal` are immutable; `training` is what the planner moves. */
export type BackendCalendarKind = 'work' | 'training' | 'personal'

/**
 * Values observed across all 94 events in the fixture. Kept as a closed union
 * so a new run type from the backend fails typecheck instead of silently
 * falling through to a default.
 */
export type BackendRunType =
  | 'easy'
  | 'steady'
  | 'tempo'
  | 'intervals'
  | 'race-pace'
  | 'long-run'
  | 'marathon-race'
  | 'mobility-stability'

export interface BackendEvent {
  id: string
  title: string
  /** ISO 8601 with offset. */
  startTime: string
  endTime: string
  description: string
  calendar: BackendCalendarKind
  /** Training events only. */
  runType?: BackendRunType
  /** Training events only. Formatted, e.g. `"20 km"`. `"0 km"` for mobility. */
  distance?: string
  /** Training events only. Free text, e.g. `"4:10 min/km (work reps)"`. */
  pace?: string
}

export interface BackendAthleteGoal {
  eventName: string
  eventDate: string
  /** `"HH:MM:SS"`, not seconds. */
  goalTime: string
}

export interface BackendCalendar {
  athleteGoal: BackendAthleteGoal
  events: BackendEvent[]
}
