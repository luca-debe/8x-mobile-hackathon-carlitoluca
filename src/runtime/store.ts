import type {
  Commitment,
  Digest,
  Insight,
  Plan,
  Session,
  User,
} from '@/domain/contract'
import { createPlanStore } from '@/plan/store'
import { createResolver } from '@/resolve/client'

import calendarJson from '../../mock/calendar.json'
import digestsJson from '../../mock/digests.json'
import insightsJson from '../../mock/insights.json'
import planJson from '../../mock/plan.json'
import userJson from '../../mock/user.json'

/**
 * App wiring. Seeds the plan store from the mock fixtures and constructs the
 * resolver.
 *
 * `baseUrl` is null for the hackathon, which puts the resolver in fixture-only
 * mode. Point it at the backend when it exists — nothing else changes.
 */

export const user = userJson as User
export const plan = planJson as unknown as Plan
export const commitments = (calendarJson as unknown as { commitments: Commitment[] })
  .commitments
export const digests = (digestsJson as unknown as { digests: Digest[] }).digests
export const insights = (insightsJson as unknown as { insights: Insight[] }).insights

const sessions: Session[] = plan.sessions

export const usePlanStore = createPlanStore({
  sessions,
  commitments,
  goal: user.goal,
  preferences: user.preferences,
})

export const resolver = createResolver({
  baseUrl: null,
})

/** The week the fixture data centres on. */
export const currentWeek =
  plan.weeks.find((w) => w.weekNumber === plan.currentWeek) ?? plan.weeks[0]!
