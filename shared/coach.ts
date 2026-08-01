/**
 * The second seam — the coach turn.
 *
 * `contract.ts` describes the conflict resolver both sides are converging on.
 * This file describes the other direction: the athlete says something in their
 * own words, Claude interprets it with tools, and proposes calendar changes the
 * athlete then approves. It is a distinct boundary and gets a distinct file.
 *
 * These types MIRROR `backend/src/eightx_hackathon/claude_coordinator.py`
 * (`AgentOutcome`) and `models.py` (`ProposedChange`, `EDITABLE_FIELDS`) rather
 * than inventing a shape. The backend drives that loop from the CLI today; when
 * it grows an HTTP handler, this is the JSON it should emit. If you change a
 * type here, change the dataclass with it, and tell the other person.
 *
 * Naming follows the fixture, not Python: camelCase over the wire, snake_case
 * inside the backend, converted at the backend's boundary. Same convention as
 * `wire.ts`.
 *
 * Audio never crosses this seam. Speech-to-text runs on the device, so the
 * backend receives `feedback` as plain text and returns `message` as plain
 * text; synthesis of that message back into audio is also the frontend's job.
 * See `frontend/src/voice/`.
 */

/** What Claude concluded. Mirrors `AgentOutcome.status`. */
export type CoachOutcomeStatus =
  /** Claude wants to change the calendar. `changes` is non-empty. */
  | 'proposal'
  /** The goal time is no longer credible. `changes` is empty by construction. */
  | 'goal_revision_required'
  /** The feedback needs no plan change. `changes` is empty. */
  | 'no_change'

/**
 * `move` changes only when a session happens; `edit` changes only what it is.
 * Mirrors `models.ALLOWED_ACTIONS`.
 */
export type ProposedChangeAction = 'move' | 'edit'

/**
 * The only keys a proposal may put into `ProposedChange.after`.
 * Mirrors `models.EDITABLE_FIELDS` exactly — a key absent here is one the
 * backend's validation layer will reject.
 */
export type EditableEventField =
  | 'startTime'
  | 'endTime'
  | 'title'
  | 'description'
  | 'runType'
  | 'distance'
  | 'pace'

/**
 * One candidate change. Never applied without the athlete's approval, which is
 * the whole reason this crosses the wire as a proposal rather than a mutation.
 */
export interface ProposedChange {
  /** Id of the training event to touch. Work and personal events are immutable. */
  trainingEventId: string
  action: ProposedChangeAction
  /**
   * The fields to overwrite, in the wire's camelCase. A `move` carries
   * `startTime` and `endTime`; an `edit` carries at least one content field.
   * Partial because which keys are present depends on the action.
   */
  after: Partial<Record<EditableEventField, string>>
  /** Short athlete-facing reason. Shown under the change in the review UI. */
  reason: string
}

/** `POST /coach` request body. */
export interface CoachRequest {
  /**
   * Free-form athlete feedback, e.g. "knee felt off on the tempo, and I'm in
   * Munich Thursday". Transcribed on-device when the athlete spoke it, typed
   * when they didn't — the backend cannot tell the difference and must not care.
   */
  feedback: string
  /**
   * ISO date, no time component. The planner refuses to touch anything before
   * this and will not move a session more than its planning window past it.
   */
  today: string
}

/** `POST /coach` response body. Mirrors `AgentOutcome`. */
export interface CoachOutcome {
  status: CoachOutcomeStatus
  /** Empty unless `status` is `proposal`. */
  changes: ProposedChange[]
  /**
   * Claude's athlete-facing paragraph. This is the text the coach speaks and
   * the text shown on screen — the same string, so voice stays an accessibility
   * affordance rather than a separate channel with its own content.
   *
   * Subject to the copy rules in SPEC.md § Copy rules: factual, no
   * encouragement, no exclamation marks.
   */
  message: string
}
