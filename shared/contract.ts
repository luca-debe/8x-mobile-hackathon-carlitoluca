/**
 * Cadence — frontend/backend contract.
 *
 * SINGLE SOURCE OF TRUTH for both sides. If you change a type here, tell the
 * other person. Everything in ../mock/*.json validates against these types.
 *
 * Conventions:
 *   - All timestamps are ISO 8601 with an explicit offset. Never bare local time.
 *   - All durations are integer minutes unless the field name says seconds.
 *   - All goal times are integer SECONDS. Formatting is a frontend concern;
 *     the backend never sends "1:29:00".
 *   - All ids are prefixed strings so they are greppable in logs.
 */

// ---------------------------------------------------------------------------
// Enums
// ---------------------------------------------------------------------------

/** The axis the solver cares about. NOT Personal vs Work. */
export type Mobility = 'FIXED' | 'MOVABLE'

export type RaceType = 'HYROX' | 'MARATHON' | 'HALF_MARATHON' | 'TEN_K'

export type Discipline = 'RUN' | 'STRENGTH' | 'HYROX_SIM' | 'MOBILITY' | 'REST'

export type SessionType =
  | 'LONG_RUN'
  | 'TEMPO'
  | 'INTERVALS'
  | 'EASY'
  | 'RECOVERY'
  | 'STEADY'
  | 'RACE_PACE'
  | 'STRENGTH'
  | 'MOBILITY'
  | 'SIMULATION'
  /** The race itself. Never movable — see `Preferences.pinnedSessionIds`. */
  | 'RACE'
  | 'REST'

export type SessionStatus =
  | 'PLANNED'
  | 'COMPLETED'
  | 'MISSED'
  | 'SKIPPED'
  | 'MOVED'
  | 'IN_CONFLICT'

/** Drives colour and filtering only. Has no effect on the solver. */
export type EventSource = 'WORK' | 'PERSONAL'

export type LocationRequirement = 'GYM' | 'OUTDOOR' | 'ANY'

export type PlanPhase = 'BASE' | 'BUILD' | 'PEAK' | 'TAPER' | 'RACE'

export type ConflictReason =
  | 'OVERLAP' // session collides with a fixed commitment
  | 'INSUFFICIENT_RECOVERY' // too close to another hard session
  | 'TRAVEL' // user is in transit / away from required location
  | 'NO_WINDOW' // no valid slot exists this week

export type DigestType =
  | 'DAILY_BRIEF'
  | 'WEEKLY_REVIEW'
  | 'RACE_COUNTDOWN'
  | 'CONFLICT_ALERT'

// ---------------------------------------------------------------------------
// User and goal
// ---------------------------------------------------------------------------

export interface TrainingWindow {
  /** 24h local time, "HH:mm". */
  earliestStart: string
  latestEnd: string
}

export interface Preferences {
  timezone: string // IANA, e.g. "Europe/Berlin"
  weekday: TrainingWindow
  weekend: TrainingWindow
  maxSessionsPerWeek: number
  /** Sessions the user will not move regardless of solver opinion. */
  pinnedSessionIds: string[]
  voiceEnabled: boolean
}

export interface Goal {
  id: string
  raceType: RaceType
  raceName: string
  /** ISO date, no time component. */
  raceDate: string
  targetTimeSeconds: number
  /** Model's current estimate given training to date. */
  currentProjectedTimeSeconds: number
  /** 0..1. How confident the model is in the projection. */
  confidence: number
  /**
   * How many further full-session misses the target can absorb before
   * currentProjectedTimeSeconds crosses targetTimeSeconds by >60s.
   */
  skipBudgetRemaining: number
}

export interface User {
  id: string
  firstName: string
  avatarUrl: string | null
  preferences: Preferences
  goal: Goal
}

// ---------------------------------------------------------------------------
// Calendar items
// ---------------------------------------------------------------------------

interface CalendarItemBase {
  id: string
  title: string
  start: string // ISO 8601 with offset
  end: string
  mobility: Mobility
}

/** Immovable. Comes from the user's calendar. We never write to it. */
export interface Commitment extends CalendarItemBase {
  kind: 'COMMITMENT'
  mobility: 'FIXED'
  source: EventSource
  location: string | null
  isAllDay: boolean
  attendeeCount: number | null
}

export interface SessionConstraints {
  /** Minimum gap from the nearest other hard session, in hours. */
  minHoursFromHardSession: number
  requiresLocation: LocationRequirement
  /** "HH:mm" local. Solver must not propose outside this. */
  earliestStart: string
  latestEnd: string
  /** Below this the session no longer produces its training effect. */
  minDurationMinutes: number
}

/** Movable. Comes from the plan. This is what the solver reschedules. */
export interface Session extends CalendarItemBase {
  kind: 'SESSION'
  mobility: 'MOVABLE'
  discipline: Discipline
  sessionType: SessionType
  status: SessionStatus
  durationMinutes: number
  distanceKm: number | null
  /** Training stress score. Higher = harder. */
  load: number
  /** 0..1 — this session's share of remaining progress toward the goal. */
  goalContribution: number
  /**
   * 1.0 = the session as designed. <1.0 = a reduced version that still
   * produces partial effect (e.g. 0.8 tempo at shorter duration).
   */
  fidelity: number
  constraints: SessionConstraints
  /** Prose description shown in the detail sheet. */
  description: string
  /** Set when status is COMPLETED and the source was auto-detected. */
  completedFrom: 'APPLE_HEALTH' | 'MANUAL' | null
}

export type CalendarItem = Commitment | Session

// ---------------------------------------------------------------------------
// Plan
// ---------------------------------------------------------------------------

export interface PlanWeek {
  weekNumber: number
  phase: PlanPhase
  /** ISO date of the Monday. */
  startDate: string
  endDate: string
  targetSessions: number
  targetDistanceKm: number
  completedSessions: number
  completedDistanceKm: number
  sessionIds: string[]
}

export interface Plan {
  id: string
  goalId: string
  totalWeeks: number
  currentWeek: number
  weeks: PlanWeek[]
  sessions: Session[]
}

// ---------------------------------------------------------------------------
// THE SEAM — POST /resolve
// ---------------------------------------------------------------------------

export interface Disruption {
  type: ConflictReason
  sessionId: string
  /** Commitment ids the session collides with. Empty for non-overlap reasons. */
  collidesWith: string[]
}

export interface ResolveRequest {
  planId: string
  disruption: Disruption
  context: {
    /** Commitments in the solver's search horizon (default: 14 days). */
    calendar: Commitment[]
    preferences: Preferences
  }
}

export interface SideEffect {
  sessionId: string
  effect: 'REDUCED_QUALITY' | 'MOVED' | 'DROPPED' | 'COMPRESSED_RECOVERY'
  /** Human-readable, shown as secondary text under the option. */
  description: string
}

export interface ResolutionOption {
  id: string
  /** 1 = best. Frontend renders in rank order. */
  rank: number
  /** Short slot label, e.g. "Thu 06:30". Frontend may reformat. */
  label: string
  proposedStart: string
  durationMinutes: number
  /** 1.0 = full session. <1.0 = reduced. Rendered as a badge when <1. */
  fidelity: number
  /** Resulting projection if this option is taken. */
  projectedTimeSeconds: number
  /** Signed delta vs Goal.currentProjectedTimeSeconds. Negative = improvement. */
  deltaSeconds: number
  /** One line. Names the cost. Empty string if genuinely free. */
  tradeoff: string
  sideEffects: SideEffect[]
  /** Exactly one option per response should be true. */
  recommended: boolean
}

export interface DoNothingOutcome {
  projectedTimeSeconds: number
  deltaSeconds: number
  confidenceDelta: number
  /** Skips remaining AFTER taking this one. Frontend warns at 0. */
  skipBudgetRemaining: number
}

export interface VoicePayload {
  /**
   * The spoken script. MUST follow the copy rules in SPEC.md — factual,
   * no encouragement, no exclamation marks. Rendered as a transcript
   * regardless of whether audio is present.
   */
  script: string
  /** null when synthesis is unavailable. Frontend hides the play control. */
  audioUrl: string | null
  durationMs: number | null
  voiceId: string | null
}

export interface ResolveResponse {
  conflictId: string
  detectedAt: string
  sessionId: string
  reason: ConflictReason
  doNothing: DoNothingOutcome
  /** 0 options means no valid slot exists. Frontend shows the honest dead-end. */
  options: ResolutionOption[]
  /**
   * Present only when options is empty. A target the plan CAN still hit.
   */
  revisedTargetSeconds: number | null
  voice: VoicePayload
}

// ---------------------------------------------------------------------------
// Digest bubbles (mock-fed for the hackathon)
// ---------------------------------------------------------------------------

export interface Digest {
  id: string
  type: DigestType
  /** Bubble caption, <= 10 chars. */
  label: string
  read: boolean
  /** Two-stop gradient for the bubble ring. */
  accentGradient: [string, string]
  headline: string
  body: string
  createdAt: string
  voice: VoicePayload | null
}

// ---------------------------------------------------------------------------
// Insights (derived; backend may compute or frontend may)
// ---------------------------------------------------------------------------

export type InsightKind =
  | 'WEEK_COMPLETION'
  | 'WEEKLY_DISTANCE'
  | 'RACE_COUNTDOWN'
  | 'PROJECTED_TIME'
  | 'DISCIPLINE_SPLIT'

export interface Insight {
  id: string
  kind: InsightKind
  title: string
  /** Primary number, pre-formatted for display. */
  value: string
  /** Optional secondary line. */
  caption: string | null
  /** 0..1 for ring/bar rendering. null for non-progress insights. */
  progress: number | null
  state: 'ON_TRACK' | 'COMPROMISE' | 'AT_RISK' | 'NEUTRAL'
  /** Optional background image for hero-style cards (countdown). */
  imageUrl: string | null
}
