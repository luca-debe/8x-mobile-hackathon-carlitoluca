import type { CoachOutcome, CoachRequest } from '@shared/coach'
import { createCoachClient, fixtureFor, isCoachOutcome } from './client'

const request: CoachRequest = {
  feedback: 'my knee felt off on the tempo',
  today: '2026-08-01',
}

const liveOutcome: CoachOutcome = {
  status: 'proposal',
  changes: [
    {
      trainingEventId: 'training-2026-08-04-tempo',
      action: 'move',
      after: {
        startTime: '2026-08-05T06:30:00+02:00',
        endTime: '2026-08-05T07:30:00+02:00',
      },
      reason: 'Wednesday morning is the first slot that clears your calendar.',
    },
  ],
  message: 'Tempo moves to Wednesday 06:30. Your projected finish does not change.',
}

const ok = () =>
  jest.fn(async () => new Response(JSON.stringify(liveOutcome), { status: 200 }))

describe('fixtureFor', () => {
  it('matches a recorded exchange on a keyword in the feedback', () => {
    const outcome = fixtureFor('my knee felt off on the tempo')
    expect(outcome?.status).toBe('proposal')
    expect(outcome?.changes[0]?.action).toBe('edit')
  })

  it('matches regardless of case', () => {
    expect(fixtureFor('KNEE hurts')?.status).toBe('proposal')
  })

  it('records a travel exchange that moves rather than edits', () => {
    const outcome = fixtureFor("I'm in Munich on Thursday")
    expect(outcome?.changes[0]?.action).toBe('move')
    expect(outcome?.changes[0]?.after.startTime).toBe('2026-08-07T06:30:00+02:00')
  })

  it('records a no-change exchange, because not every report needs a plan change', () => {
    const outcome = fixtureFor('slept badly last night')
    expect(outcome?.status).toBe('no_change')
    expect(outcome?.changes).toEqual([])
  })

  it('falls back to the default exchange, so no input produces nothing', () => {
    const outcome = fixtureFor('the weather was nice')
    expect(outcome?.status).toBe('no_change')
    expect(outcome?.message).toBeTruthy()
  })

  it('keeps every recorded message free of exclamation marks, per the copy rules', () => {
    const inputs = ['knee', 'munich', 'slept', 'unmatched']
    for (const input of inputs) {
      expect(fixtureFor(input)?.message).not.toContain('!')
    }
  })
})

describe('createCoachClient', () => {
  it('returns the live outcome when the backend answers', async () => {
    const client = createCoachClient({
      baseUrl: 'https://api.cadence.test',
      fetchImpl: ok() as never,
    })

    const result = await client.send(request)

    expect(result.source).toBe('LIVE')
    expect(result.degradedReason).toBeNull()
    expect(result.outcome?.message).toBe(liveOutcome.message)
  })

  it('posts the feedback and today to /coach', async () => {
    const fetchImpl = ok()
    await createCoachClient({
      baseUrl: 'https://api.cadence.test',
      fetchImpl: fetchImpl as never,
    }).send(request)

    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api.cadence.test/coach')
    expect(JSON.parse(init.body as string)).toEqual(request)
  })

  it('runs on fixtures with no backend configured', async () => {
    const client = createCoachClient({ baseUrl: null })

    const result = await client.send(request)

    expect(result.source).toBe('FIXTURE')
    expect(result.degradedReason).toBe('NO_BACKEND')
    expect(result.outcome?.status).toBe('proposal')
  })

  it('falls back to a fixture when the network fails', async () => {
    const client = createCoachClient({
      baseUrl: 'https://api.cadence.test',
      fetchImpl: jest.fn(async () => {
        throw new Error('offline')
      }) as never,
    })

    const result = await client.send(request)

    expect(result).toMatchObject({ source: 'FIXTURE', degradedReason: 'NETWORK_ERROR' })
  })

  it('falls back to a fixture on a 500', async () => {
    const client = createCoachClient({
      baseUrl: 'https://api.cadence.test',
      fetchImpl: jest.fn(async () => new Response('boom', { status: 500 })) as never,
    })

    expect(await client.send(request)).toMatchObject({
      source: 'FIXTURE',
      degradedReason: 'BAD_STATUS',
    })
  })

  it('rejects a well-formed response carrying an unknown status', async () => {
    const client = createCoachClient({
      baseUrl: 'https://api.cadence.test',
      fetchImpl: jest.fn(
        async () =>
          new Response(JSON.stringify({ status: 'rescheduled', changes: [], message: 'x' }), {
            status: 200,
          }),
      ) as never,
    })

    expect(await client.send(request)).toMatchObject({
      source: 'FIXTURE',
      degradedReason: 'BAD_PAYLOAD',
    })
  })
})

describe('isCoachOutcome', () => {
  it('accepts each status the backend can return', () => {
    for (const status of ['proposal', 'goal_revision_required', 'no_change']) {
      expect(isCoachOutcome({ status, changes: [], message: '' })).toBe(true)
    }
  })

  it('rejects a missing changes array', () => {
    expect(isCoachOutcome({ status: 'no_change', message: '' })).toBe(false)
  })

  it('rejects a non-string message', () => {
    expect(isCoachOutcome({ status: 'no_change', changes: [], message: 42 })).toBe(false)
  })

  it('rejects non-objects', () => {
    expect(isCoachOutcome(null)).toBe(false)
    expect(isCoachOutcome('proposal')).toBe(false)
  })
})
