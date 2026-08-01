import type { Digest, Insight } from '@/domain/contract'
import { adaptCalendar } from '@/integration/calendarAdapter'
import { buildDemoSeed } from '@/integration/demoScenario'
import type { BackendCalendar } from '@shared/wire'
import { createCoachClient } from '@/coach/client'
import { createPlanStore } from '@/plan/store'
import { createResolver } from '@/resolve/client'

import backendCalendar from '@/integration/__fixtures__/backendCalendar.json'
import digestsJson from '../../mock/digests.json'
import insightsJson from '../../mock/insights.json'

/**
 * App wiring — the only place static seed data is read.
 *
 * The plan comes from the backend's own calendar fixture, adapted to the app
 * contract and overlaid with the demo conflicts. Everything the UI renders
 * afterwards reads from the zustand store, so state changes propagate.
 *
 * `baseUrl` is null for now, which puts the resolver in fixture-only mode
 * against `mock/conflicts.json`. Point it at the backend once `POST /resolve`
 * exists; nothing else changes.
 *
 * NOTE: `__fixtures__/backendCalendar.json` is a copy of
 * `backend/fixtures/calendar.json`. After the repo restructure this should
 * import the backend's copy directly so the two cannot drift.
 */

const adapted = adaptCalendar(backendCalendar as BackendCalendar)
const seed = buildDemoSeed(adapted)

export const goal = seed.goal
export const preferences = seed.preferences
export const raceSessionId = adapted.raceSessionId

/** Athlete identity. No auth in scope, so this is the single hardcoded user. */
export const user = { firstName: 'Luca' } as const

export const digests = (digestsJson as unknown as { digests: Digest[] }).digests
export const insights = (insightsJson as unknown as { insights: Insight[] }).insights

export const usePlanStore = createPlanStore({
  sessions: seed.sessions,
  commitments: seed.commitments,
  goal: seed.goal,
  preferences: seed.preferences,
})

export const resolver = createResolver({
  baseUrl: null,
})

/**
 * The coach seam. Fixture-only for the same reason the resolver is: point it at
 * the backend once `POST /coach` exists and nothing else changes.
 *
 * Both should read one base URL from the environment rather than two nulls here.
 * Left explicit until the backend has an HTTP surface to point at.
 */
export const coach = createCoachClient({
  baseUrl: null,
})
