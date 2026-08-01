import React from 'react'
import { render, userEvent } from '@testing-library/react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import type { CoachTurn } from '@/coach/useCoachTurn'
import { CoachSheet } from './CoachSheet'

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
}

function turnWith(overrides: Partial<CoachTurn> = {}): CoachTurn {
  return {
    state: 'IDLE',
    feedback: null,
    outcome: null,
    failure: null,
    degradedReason: null,
    canListen: true,
    permissionDenied: false,
    listen: jest.fn(async () => {}),
    finish: jest.fn(async () => {}),
    submit: jest.fn(async () => {}),
    reset: jest.fn(),
    ...overrides,
  }
}

const proposal = {
  status: 'proposal' as const,
  changes: [
    {
      trainingEventId: 'training-2026-08-04-tempo',
      action: 'edit' as const,
      after: { runType: 'easy', distance: '6 km' },
      reason: 'A tempo on a sore knee risks the next three weeks.',
    },
  ],
  message: "I cut Tuesday's tempo to an easy 6 km.",
}

async function renderSheet(
  turn: CoachTurn,
  props: Partial<Parameters<typeof CoachSheet>[0]> = {},
) {
  const onClose = jest.fn()
  const view = await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <CoachSheet turn={turn} onClose={onClose} {...props} />
    </SafeAreaProvider>,
  )
  return { view, onClose }
}

describe('CoachSheet — asking', () => {
  it('opens by asking, not by reporting', async () => {
    const { view } = await renderSheet(turnWith())
    expect(view.getByText('Tell me how it went.')).toBeTruthy()
  })

  it('offers the keyboard even when the microphone is unavailable', async () => {
    const { view } = await renderSheet(turnWith({ canListen: false }))
    expect(view.getByLabelText('Tell the coach how it went')).toBeTruthy()
    expect(view.queryByLabelText('Record what you want to say')).toBeNull()
  })

  it('sends typed feedback', async () => {
    const user = userEvent.setup()
    const turn = turnWith()
    const { view } = await renderSheet(turn)

    await user.type(view.getByLabelText('Tell the coach how it went'), 'knee felt off')
    await user.press(view.getByLabelText('Send'))

    expect(turn.submit).toHaveBeenCalledWith('knee felt off')
  })

  it('opens the microphone on the first tap', async () => {
    const user = userEvent.setup()
    const turn = turnWith()
    const { view } = await renderSheet(turn)

    await user.press(view.getByLabelText('Record what you want to say'))

    expect(turn.listen).toHaveBeenCalled()
  })

  it('stops and sends on the second tap', async () => {
    const user = userEvent.setup()
    const turn = turnWith({ state: 'LISTENING' })
    const { view } = await renderSheet(turn)

    await user.press(view.getByLabelText('Stop recording and send'))

    expect(turn.finish).toHaveBeenCalled()
  })

  it('says the microphone is off rather than leaving a dead button', async () => {
    const { view } = await renderSheet(turnWith({ permissionDenied: true }))
    expect(view.getByText(/Microphone access is off/)).toBeTruthy()
  })
})

describe('CoachSheet — answering', () => {
  it('shows what it heard before acting on it', async () => {
    const { view } = await renderSheet(
      turnWith({ state: 'ANSWERED', feedback: 'knee felt off', outcome: proposal }),
    )
    expect(view.getByText('knee felt off')).toBeTruthy()
  })

  it('renders the proposed change with its reason', async () => {
    const { view } = await renderSheet(
      turnWith({ state: 'ANSWERED', feedback: 'knee', outcome: proposal }),
    )
    expect(view.getByText('EDIT')).toBeTruthy()
    expect(
      view.getByText('A tempo on a sore knee risks the next three weeks.'),
    ).toBeTruthy()
  })

  it('resolves the event id to a session title when the caller can', async () => {
    const { view } = await renderSheet(
      turnWith({ state: 'ANSWERED', feedback: 'knee', outcome: proposal }),
      { resolveTitle: () => 'Tempo run' },
    )
    expect(view.getByText('Tempo run')).toBeTruthy()
  })

  it('falls back to the raw id rather than rendering a blank row', async () => {
    const { view } = await renderSheet(
      turnWith({ state: 'ANSWERED', feedback: 'knee', outcome: proposal }),
    )
    expect(view.getByText('training-2026-08-04-tempo')).toBeTruthy()
  })

  it('shows the reply as text, so voice is never required to read it', async () => {
    const { view } = await renderSheet(
      turnWith({ state: 'ANSWERED', feedback: 'knee', outcome: proposal }),
    )
    expect(view.getByText("I cut Tuesday's tempo to an easy 6 km.")).toBeTruthy()
  })

  it('applies nothing on its own — approval is a separate, explicit act', async () => {
    const user = userEvent.setup()
    const onApprove = jest.fn()
    const { view } = await renderSheet(
      turnWith({ state: 'ANSWERED', feedback: 'knee', outcome: proposal }),
      { onApprove },
    )

    expect(onApprove).not.toHaveBeenCalled()
    await user.press(view.getByText('Apply these changes'))
    expect(onApprove).toHaveBeenCalledWith(proposal.changes)
  })

  it('offers no approval when there is nothing to approve', async () => {
    const { view } = await renderSheet(
      turnWith({
        state: 'ANSWERED',
        feedback: 'slept badly',
        outcome: { status: 'no_change', changes: [], message: 'The plan stands.' },
      }),
      { onApprove: jest.fn() },
    )
    expect(view.queryByText('Apply these changes')).toBeNull()
    expect(view.getByText('Nothing needs to change.')).toBeTruthy()
  })

  it('names a goal revision as its own outcome, not as a proposal', async () => {
    const { view } = await renderSheet(
      turnWith({
        state: 'ANSWERED',
        feedback: 'missed three weeks',
        outcome: {
          status: 'goal_revision_required',
          changes: [],
          message: 'Three weeks out puts 3:15 out of reach.',
        },
      }),
    )
    expect(view.getByText('Your target needs revisiting.')).toBeTruthy()
  })
})

describe('CoachSheet — failure', () => {
  it('says it did not catch that, and points at the keyboard', async () => {
    const { view } = await renderSheet(turnWith({ state: 'FAILED', failure: 'NOT_UNDERSTOOD' }))
    expect(view.getByText(/did not catch that/)).toBeTruthy()
  })

  it('distinguishes an unreachable planner from a misheard sentence', async () => {
    const { view } = await renderSheet(turnWith({ state: 'FAILED', failure: 'NO_ANSWER' }))
    expect(view.getByText(/could not reach the planner/)).toBeTruthy()
  })
})
