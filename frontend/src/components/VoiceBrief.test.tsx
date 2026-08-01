import React from 'react'
import { render, userEvent } from '@testing-library/react-native'
import type { CoachSpeech } from '@/voice/useCoachSpeech'
import { VoiceBrief } from './VoiceBrief'

const SCRIPT = "Tuesday's tempo collides with the Acme kickoff."

function speechWith(overrides: Partial<CoachSpeech> = {}): CoachSpeech {
  return {
    state: 'IDLE',
    failure: null,
    canSpeak: true,
    speak: jest.fn(async () => {}),
    stop: jest.fn(),
    ...overrides,
  }
}

const renderBrief = (props: Partial<Parameters<typeof VoiceBrief>[0]> = {}) =>
  render(<VoiceBrief script={SCRIPT} cacheKey="cft_test" {...props} />)

describe('VoiceBrief', () => {
  it('renders the script whether or not it can be spoken', async () => {
    const view = await renderBrief({ speech: speechWith({ canSpeak: false }) })
    expect(view.getByText(SCRIPT)).toBeTruthy()
  })

  it('renders nothing at all for an empty script', async () => {
    const view = await renderBrief({ script: '   ' })
    expect(view.queryByText('BRIEF')).toBeNull()
  })

  it('hides the play control when nothing can produce audio', async () => {
    const view = await renderBrief({ speech: speechWith({ canSpeak: false }) })
    expect(view.queryByLabelText('Play the spoken brief')).toBeNull()
  })

  it('does not speak on mount — voice is opt-in per interaction', async () => {
    const speech = speechWith()
    await renderBrief({ speech })
    expect(speech.speak).not.toHaveBeenCalled()
  })

  it('speaks on press', async () => {
    const user = userEvent.setup()
    const speech = speechWith()
    const view = await renderBrief({ speech })

    await user.press(view.getByLabelText('Play the spoken brief'))

    expect(speech.speak).toHaveBeenCalled()
  })

  it('offers stop while speaking, so a second tap does not stack a voice', async () => {
    const view = await renderBrief({ speech: speechWith({ state: 'PLAYING' }) })
    expect(view.getByLabelText('Stop the spoken brief')).toBeTruthy()
  })

  it('marks itself busy and unpressable while synthesising', async () => {
    const speech = speechWith({ state: 'SYNTHESIZING' })
    const user = userEvent.setup()
    const view = await renderBrief({ speech })

    const control = view.getByLabelText('Preparing audio')
    await user.press(control)

    expect(speech.speak).not.toHaveBeenCalled()
  })

  it('names an audio failure without dressing it as an error, since the text works', async () => {
    const view = await renderBrief({
      speech: speechWith({ state: 'UNAVAILABLE', failure: 'BAD_STATUS' }),
    })
    expect(view.getByText('Audio unavailable. The brief is above.')).toBeTruthy()
    expect(view.getByText(SCRIPT)).toBeTruthy()
  })

  it('takes a custom label, so the coach reply is not also called a brief', async () => {
    const view = await renderBrief({ label: 'COACH', speech: speechWith() })
    expect(view.getByText('COACH')).toBeTruthy()
  })
})
