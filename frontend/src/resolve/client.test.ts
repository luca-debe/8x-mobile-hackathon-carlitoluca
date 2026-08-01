import type { ResolveRequest, ResolveResponse } from '@/domain/contract'
import { createResolver, fixtureFor } from './client'

const request: ResolveRequest = {
  planId: 'plan_berlin_marathon',
  disruption: {
    type: 'OVERLAP',
    sessionId: 'training-2026-08-04-tempo',
    collidesWith: ['work-2026-08-04-acme-kickoff'],
  },
  context: { calendar: [], preferences: {} as never },
}

const liveResponse: ResolveResponse = {
  conflictId: 'cft_live',
  detectedAt: '2026-08-01T09:12:00+02:00',
  sessionId: 'training-2026-08-04-tempo',
  reason: 'OVERLAP',
  doNothing: {
    projectedTimeSeconds: 11955,
    deltaSeconds: 225,
    confidenceDelta: -0.06,
    skipBudgetRemaining: 2,
  },
  options: [],
  revisedTargetSeconds: null,
  voice: { script: 'live', audioUrl: null, durationMs: null, voiceId: null },
}

const ok = () =>
  jest.fn(async () => new Response(JSON.stringify(liveResponse), { status: 200 }))

describe('fixtureFor', () => {
  it('finds the hero conflict by session id', () => {
    const fixture = fixtureFor('training-2026-08-04-tempo')
    expect(fixture?.conflictId).toBe('cft_tempo_acme_kickoff')
  })

  it('returns three priced options for the hero conflict', () => {
    const fixture = fixtureFor('training-2026-08-04-tempo')
    expect(fixture?.options).toHaveLength(3)
  })

  it('marks exactly one option as recommended', () => {
    const fixture = fixtureFor('training-2026-08-04-tempo')
    expect(fixture?.options.filter((o) => o.recommended)).toHaveLength(1)
  })

  it('finds the dead-end conflict, which offers a revised target and no options', () => {
    const fixture = fixtureFor('training-2026-08-08-long-run')
    expect(fixture?.options).toEqual([])
    expect(fixture?.revisedTargetSeconds).toBe(11820)
  })

  it('finds the free-move conflict, whose only option costs nothing', () => {
    const fixture = fixtureFor('training-2026-08-05-mobility')
    expect(fixture?.options[0]?.deltaSeconds).toBe(0)
  })

  it('returns null for a session with no recorded conflict', () => {
    expect(fixtureFor('ses_does_not_exist')).toBeNull()
  })
})

describe('createResolver', () => {
  it('returns the live response when the backend answers', async () => {
    const resolver = createResolver({ baseUrl: 'https://api.test', fetchImpl: ok() })
    const result = await resolver.resolve(request)
    expect(result.source).toBe('LIVE')
    expect(result.response?.conflictId).toBe('cft_live')
  })

  it('falls back to the fixture when the network throws', async () => {
    const resolver = createResolver({
      baseUrl: 'https://api.test',
      fetchImpl: jest.fn(async () => {
        throw new TypeError('Network request failed')
      }),
    })
    const result = await resolver.resolve(request)
    expect(result.source).toBe('FIXTURE')
    expect(result.response?.conflictId).toBe('cft_tempo_acme_kickoff')
  })

  it('falls back to the fixture on a server error rather than surfacing a 500', async () => {
    const resolver = createResolver({
      baseUrl: 'https://api.test',
      fetchImpl: jest.fn(async () => new Response('boom', { status: 500 })),
    })
    const result = await resolver.resolve(request)
    expect(result.source).toBe('FIXTURE')
    expect(result.response?.conflictId).toBe('cft_tempo_acme_kickoff')
  })

  it('falls back to the fixture when the backend returns unparseable JSON', async () => {
    const resolver = createResolver({
      baseUrl: 'https://api.test',
      fetchImpl: jest.fn(async () => new Response('<html>gateway</html>', { status: 200 })),
    })
    const result = await resolver.resolve(request)
    expect(result.source).toBe('FIXTURE')
  })

  it('uses the fixture directly when no backend is configured', async () => {
    const fetchImpl = ok()
    const resolver = createResolver({ baseUrl: null, fetchImpl })
    const result = await resolver.resolve(request)
    expect(result.source).toBe('FIXTURE')
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('reports an unavailable state, not a spinner, when neither backend nor fixture can answer', async () => {
    const resolver = createResolver({
      baseUrl: 'https://api.test',
      fetchImpl: jest.fn(async () => {
        throw new TypeError('Network request failed')
      }),
    })
    const result = await resolver.resolve({
      ...request,
      disruption: { ...request.disruption, sessionId: 'ses_unknown' },
    })
    expect(result.source).toBe('UNAVAILABLE')
    expect(result.response).toBeNull()
  })

  it('explains why it degraded so the UI can say more than "offline"', async () => {
    const resolver = createResolver({
      baseUrl: 'https://api.test',
      fetchImpl: jest.fn(async () => new Response('boom', { status: 503 })),
    })
    const result = await resolver.resolve(request)
    expect(result.degradedReason).toBe('BAD_STATUS')
  })

  it('reports no degraded reason on a successful live call', async () => {
    const resolver = createResolver({ baseUrl: 'https://api.test', fetchImpl: ok() })
    const result = await resolver.resolve(request)
    expect(result.degradedReason).toBeNull()
  })
})
