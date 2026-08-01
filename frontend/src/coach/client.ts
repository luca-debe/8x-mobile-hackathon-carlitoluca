import type { CoachOutcome, CoachRequest } from '@shared/coach'
import coachFixtures from '@mock/coach.json'

/**
 * The coach seam. `POST /coach`.
 *
 * The second boundary, alongside `resolve/client.ts`. Same construction and the
 * same reasoning: fetch injected, degradation as a return value, and a recorded
 * fixture so the whole loop demos with the backend absent.
 *
 * What crosses it is text in both directions. The athlete's words are
 * transcribed on the device (`voice/useVoiceInput.ts`), the backend runs the
 * Claude tool loop, and the reply comes back as prose the device synthesises
 * (`voice/useCoachSpeech.ts`). The LLM and its tools never leak to this side.
 */

export type CoachDegradedReason =
  | 'NO_BACKEND'
  | 'NETWORK_ERROR'
  | 'BAD_STATUS'
  | 'BAD_PAYLOAD'

export interface CoachResult {
  source: 'LIVE' | 'FIXTURE' | 'UNAVAILABLE'
  outcome: CoachOutcome | null
  /** Why we are not on the live path. Null when `source` is LIVE. */
  degradedReason: CoachDegradedReason | null
}

export interface CoachConfig {
  /** Null runs fixture-only — the default for the hackathon demo. */
  baseUrl: string | null
  fetchImpl?: typeof fetch
  timeoutMs?: number
}

interface FixtureExchange {
  match: string
  outcome: CoachOutcome
}

const EXCHANGES = (coachFixtures as { exchanges: FixtureExchange[] }).exchanges

/**
 * Picks a recorded outcome by keyword. Crude on purpose: it exists so the demo
 * survives a dead backend, not to imitate the planner. Anything unmatched gets
 * the `default` exchange, so there is no input that produces nothing.
 */
export function fixtureFor(feedback: string): CoachOutcome | null {
  const haystack = feedback.toLowerCase()
  const hit = EXCHANGES.find((e) => e.match !== 'default' && haystack.includes(e.match))
  const fallback = EXCHANGES.find((e) => e.match === 'default')
  return hit?.outcome ?? fallback?.outcome ?? null
}

const degraded = (
  feedback: string,
  reason: CoachDegradedReason,
): CoachResult => {
  const fixture = fixtureFor(feedback)
  return fixture
    ? { source: 'FIXTURE', outcome: fixture, degradedReason: reason }
    : { source: 'UNAVAILABLE', outcome: null, degradedReason: reason }
}

/**
 * Guards the one field the UI acts on. A `status` outside the union, or `changes`
 * that is not an array, would otherwise reach the review screen and render as a
 * proposal with no changes — a silent lie about what the planner decided.
 */
export function isCoachOutcome(payload: unknown): payload is CoachOutcome {
  if (typeof payload !== 'object' || payload === null) return false
  const body = payload as Record<string, unknown>
  return (
    (body.status === 'proposal' ||
      body.status === 'goal_revision_required' ||
      body.status === 'no_change') &&
    Array.isArray(body.changes) &&
    typeof body.message === 'string'
  )
}

export function createCoachClient(config: CoachConfig) {
  const doFetch = config.fetchImpl ?? globalThis.fetch
  // Longer than the resolver's 6s: this waits on a multi-round Claude tool loop,
  // not a solver.
  const timeoutMs = config.timeoutMs ?? 30_000

  async function send(request: CoachRequest): Promise<CoachResult> {
    if (!config.baseUrl) return degraded(request.feedback, 'NO_BACKEND')

    let res: Response
    try {
      res = await doFetch(`${config.baseUrl}/coach`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
        signal: AbortSignal.timeout(timeoutMs),
      })
    } catch {
      return degraded(request.feedback, 'NETWORK_ERROR')
    }

    if (!res.ok) return degraded(request.feedback, 'BAD_STATUS')

    let payload: unknown
    try {
      payload = await res.json()
    } catch {
      return degraded(request.feedback, 'BAD_PAYLOAD')
    }

    if (!isCoachOutcome(payload)) return degraded(request.feedback, 'BAD_PAYLOAD')

    return { source: 'LIVE', outcome: payload, degradedReason: null }
  }

  return { send }
}
