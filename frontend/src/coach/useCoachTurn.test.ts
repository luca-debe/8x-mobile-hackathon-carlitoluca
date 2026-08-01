import { act, renderHook } from '@testing-library/react-native'
import type { CoachResult } from './client'
import { createCoachClient } from './client'
import { useCoachTurn } from './useCoachTurn'
import type { VoiceInput } from '@/voice/useVoiceInput'

const TODAY = new Date(2026, 7, 1)

/** A microphone stand-in, so the loop is testable without native audio. */
function fakeVoiceInput(overrides: Partial<VoiceInput> = {}): VoiceInput {
  return {
    state: 'IDLE',
    transcript: null,
    failure: null,
    permissionDenied: false,
    canRecord: true,
    level: 0,
    start: jest.fn(async () => true),
    stop: jest.fn(async () => 'my knee felt off on the tempo'),
    reset: jest.fn(),
    ...overrides,
  }
}

const fixtureCoach = () => createCoachClient({ baseUrl: null })

describe('useCoachTurn — the typed path', () => {
  it('starts idle', async () => {
    const { result } = await renderHook(() =>
      useCoachTurn({ coach: fixtureCoach(), today: TODAY, voiceInput: fakeVoiceInput() }),
    )
    expect(result.current.state).toBe('IDLE')
    expect(result.current.outcome).toBeNull()
  })

  it('sends typed feedback and lands on an answer', async () => {
    const { result } = await renderHook(() =>
      useCoachTurn({ coach: fixtureCoach(), today: TODAY, voiceInput: fakeVoiceInput() }),
    )

    await act(async () => {
      await result.current.submit('my knee felt off')
    })

    expect(result.current.state).toBe('ANSWERED')
    expect(result.current.feedback).toBe('my knee felt off')
    expect(result.current.outcome?.status).toBe('proposal')
  })

  it('sends the local calendar date, not a UTC-shifted one', async () => {
    const send = jest.fn(
      async (): Promise<CoachResult> => ({
        source: 'LIVE',
        outcome: { status: 'no_change', changes: [], message: 'ok' },
        degradedReason: null,
      }),
    )
    // 00:30 local — `toISOString().slice(0,10)` would report July 31 in Berlin.
    const justAfterMidnight = new Date(2026, 7, 1, 0, 30)
    const { result } = await renderHook(() =>
      useCoachTurn({ coach: { send }, today: justAfterMidnight, voiceInput: fakeVoiceInput() }),
    )

    await act(async () => {
      await result.current.submit('hi')
    })

    expect(send).toHaveBeenCalledWith({ feedback: 'hi', today: '2026-08-01' })
  })

  it('trims before sending, so the planner never sees padding', async () => {
    const send = jest.fn(
      async (): Promise<CoachResult> => ({
        source: 'LIVE',
        outcome: { status: 'no_change', changes: [], message: 'ok' },
        degradedReason: null,
      }),
    )
    const { result } = await renderHook(() =>
      useCoachTurn({ coach: { send }, today: TODAY, voiceInput: fakeVoiceInput() }),
    )

    await act(async () => {
      await result.current.submit('   knee hurts   ')
    })

    expect(send).toHaveBeenCalledWith(expect.objectContaining({ feedback: 'knee hurts' }))
  })

  it('does not spend a request on empty input', async () => {
    const send = jest.fn()
    const { result } = await renderHook(() =>
      useCoachTurn({ coach: { send }, today: TODAY, voiceInput: fakeVoiceInput() }),
    )

    await act(async () => {
      await result.current.submit('   ')
    })

    expect(send).not.toHaveBeenCalled()
    expect(result.current.state).toBe('IDLE')
  })

  it('reports the fixture path honestly rather than passing it off as the planner', async () => {
    const { result } = await renderHook(() =>
      useCoachTurn({ coach: fixtureCoach(), today: TODAY, voiceInput: fakeVoiceInput() }),
    )

    await act(async () => {
      await result.current.submit('knee')
    })

    expect(result.current.degradedReason).toBe('NO_BACKEND')
  })

  it('fails when no outcome comes back at all', async () => {
    const send = jest.fn(
      async (): Promise<CoachResult> => ({
        source: 'UNAVAILABLE',
        outcome: null,
        degradedReason: 'BAD_PAYLOAD',
      }),
    )
    const { result } = await renderHook(() =>
      useCoachTurn({ coach: { send }, today: TODAY, voiceInput: fakeVoiceInput() }),
    )

    await act(async () => {
      await result.current.submit('hi')
    })

    expect(result.current.state).toBe('FAILED')
    expect(result.current.failure).toBe('NO_ANSWER')
  })
})

describe('useCoachTurn — the spoken path', () => {
  it('transcribes and sends in one step', async () => {
    const voice = fakeVoiceInput()
    const { result } = await renderHook(() =>
      useCoachTurn({ coach: fixtureCoach(), today: TODAY, voiceInput: voice }),
    )

    await act(async () => {
      await result.current.listen()
    })
    expect(result.current.state).toBe('LISTENING')
    expect(voice.start).toHaveBeenCalled()

    await act(async () => {
      await result.current.finish()
    })

    expect(voice.stop).toHaveBeenCalled()
    expect(result.current.feedback).toBe('my knee felt off on the tempo')
    expect(result.current.state).toBe('ANSWERED')
  })

  it('reaches the same outcome whether spoken or typed', async () => {
    const spoken = await renderHook(() =>
      useCoachTurn({ coach: fixtureCoach(), today: TODAY, voiceInput: fakeVoiceInput() }),
    )
    await act(async () => {
      await spoken.result.current.listen()
    })
    await act(async () => {
      await spoken.result.current.finish()
    })

    const typed = await renderHook(() =>
      useCoachTurn({ coach: fixtureCoach(), today: TODAY, voiceInput: fakeVoiceInput() }),
    )
    await act(async () => {
      await typed.result.current.submit('my knee felt off on the tempo')
    })

    expect(spoken.result.current.outcome).toEqual(typed.result.current.outcome)
  })

  it('walks back out of LISTENING when the microphone never opened', async () => {
    const voice = fakeVoiceInput({
      start: jest.fn(async () => false),
      permissionDenied: true,
    })
    const { result } = await renderHook(() =>
      useCoachTurn({ coach: fixtureCoach(), today: TODAY, voiceInput: voice }),
    )

    await act(async () => {
      await result.current.listen()
    })

    expect(result.current.state).toBe('FAILED')
    expect(result.current.permissionDenied).toBe(true)
  })

  it('says it did not catch anything when nothing was transcribed', async () => {
    const voice = fakeVoiceInput({ stop: jest.fn(async () => null) })
    const { result } = await renderHook(() =>
      useCoachTurn({ coach: fixtureCoach(), today: TODAY, voiceInput: voice }),
    )

    await act(async () => {
      await result.current.listen()
    })
    await act(async () => {
      await result.current.finish()
    })

    expect(result.current.state).toBe('FAILED')
    expect(result.current.failure).toBe('NOT_UNDERSTOOD')
  })

  it('hides the microphone but keeps the typed path when voice is unconfigured', async () => {
    const { result } = await renderHook(() =>
      useCoachTurn({
        coach: fixtureCoach(),
        today: TODAY,
        voiceInput: fakeVoiceInput({ canRecord: false }),
      }),
    )

    expect(result.current.canListen).toBe(false)

    await act(async () => {
      await result.current.submit('knee')
    })
    expect(result.current.state).toBe('ANSWERED')
  })

  it('clears everything on reset', async () => {
    const voice = fakeVoiceInput()
    const { result } = await renderHook(() =>
      useCoachTurn({ coach: fixtureCoach(), today: TODAY, voiceInput: voice }),
    )

    await act(async () => {
      await result.current.submit('knee')
    })
    await act(async () => {
      result.current.reset()
    })

    expect(result.current.state).toBe('IDLE')
    expect(result.current.outcome).toBeNull()
    expect(result.current.feedback).toBeNull()
    expect(voice.reset).toHaveBeenCalled()
  })
})
