import type { ResolveRequest, ResolveResponse } from '@/domain/contract'
import conflictFixtures from '../../mock/conflicts.json'

/**
 * The single seam. SPEC.md § Architecture and the seam.
 *
 * Everything behind this — the constraint solver, goal-time projection, LLM
 * reasoning, ElevenLabs synthesis — is the backend's problem. The frontend
 * only knows this one call, which is why it is buildable and demoable with
 * the backend absent.
 *
 * Fetch is injected rather than intercepted. SPEC.md § Testing Decisions names
 * MSW; injection tests the same observable behaviour (which response comes
 * back, and what the UI is told about degradation) without a second HTTP
 * mocking stack in a React Native jest environment.
 */

export type DegradedReason =
  | 'NO_BACKEND'
  | 'NETWORK_ERROR'
  | 'BAD_STATUS'
  | 'BAD_PAYLOAD'

export interface ResolveResult {
  source: 'LIVE' | 'FIXTURE' | 'UNAVAILABLE'
  response: ResolveResponse | null
  /** Why we are not on the live path. Null when `source` is LIVE. */
  degradedReason: DegradedReason | null
}

export interface ResolverConfig {
  /** Null runs fixture-only — the default for the hackathon demo. */
  baseUrl: string | null
  fetchImpl?: typeof fetch
  timeoutMs?: number
}

interface FixtureExchange {
  response: ResolveResponse
}

const EXCHANGES = (conflictFixtures as { exchanges: FixtureExchange[] }).exchanges

/**
 * Recorded resolver responses, keyed by the session in conflict.
 * `mock/conflicts.json` is the contract fixture; see mock/README.md.
 */
export function fixtureFor(sessionId: string): ResolveResponse | null {
  return EXCHANGES.find((e) => e.response.sessionId === sessionId)?.response ?? null
}

const degraded = (
  sessionId: string,
  reason: DegradedReason,
): ResolveResult => {
  const fixture = fixtureFor(sessionId)
  return fixture
    ? { source: 'FIXTURE', response: fixture, degradedReason: reason }
    : { source: 'UNAVAILABLE', response: null, degradedReason: reason }
}

export function createResolver(config: ResolverConfig) {
  const doFetch = config.fetchImpl ?? globalThis.fetch
  const timeoutMs = config.timeoutMs ?? 6000

  async function resolve(request: ResolveRequest): Promise<ResolveResult> {
    const { sessionId } = request.disruption

    if (!config.baseUrl) return degraded(sessionId, 'NO_BACKEND')

    let res: Response
    try {
      res = await doFetch(`${config.baseUrl}/resolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
        signal: AbortSignal.timeout(timeoutMs),
      })
    } catch {
      return degraded(sessionId, 'NETWORK_ERROR')
    }

    if (!res.ok) return degraded(sessionId, 'BAD_STATUS')

    try {
      const response = (await res.json()) as ResolveResponse
      return { source: 'LIVE', response, degradedReason: null }
    } catch {
      return degraded(sessionId, 'BAD_PAYLOAD')
    }
  }

  return { resolve }
}
