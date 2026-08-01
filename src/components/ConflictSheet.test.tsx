import React from 'react'
import { render, userEvent } from '@testing-library/react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import type { ResolveResponse } from '@/domain/contract'
import { ConflictSheet } from './ConflictSheet'
import { fixtureFor } from '@/resolve/client'

/**
 * RTL 14 made `render` async. Every helper here awaits it.
 */

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
}

const renderSheet = async (
  conflict: ResolveResponse,
  overrides: Partial<React.ComponentProps<typeof ConflictSheet>> = {},
) => {
  const props = {
    conflict,
    currentProjectedSeconds: 5352,
    onChoose: jest.fn(),
    onSkip: jest.fn(),
    onDismiss: jest.fn(),
    ...overrides,
  }
  const view = await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <ConflictSheet {...props} />
    </SafeAreaProvider>,
  )
  return { props, view }
}

const hero = () => fixtureFor('ses_w13_tue_tempo')!
const deadEnd = () => fixtureFor('ses_w13_sun_long')!
const freeMove = () => fixtureFor('ses_w13_mon_strength')!

describe('ConflictSheet — hero conflict', () => {
  it('renders nothing when there is no conflict', async () => {
    const view = await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <ConflictSheet
          conflict={null}
          currentProjectedSeconds={5352}
          onChoose={jest.fn()}
          onSkip={jest.fn()}
          onDismiss={jest.fn()}
        />
      </SafeAreaProvider>,
    )
    expect(view.queryByText(/collides/)).toBeNull()
  })

  it('names what the session collides with', async () => {
    const { view } = await renderSheet(hero())
    expect(view.getByText('This session collides with a commitment.')).toBeTruthy()
  })

  it('shows every option slot', async () => {
    const { view } = await renderSheet(hero())
    expect(view.getByText('Wed 06:30')).toBeTruthy()
    expect(view.getByText('Thu 06:30')).toBeTruthy()
    expect(view.getByText('Tue 06:30')).toBeTruthy()
  })

  it('prices every option in goal time', async () => {
    const { view } = await renderSheet(hero())
    expect(view.getByText('1:29:28')).toBeTruthy()
    expect(view.getByText('1:29:32')).toBeTruthy()
    expect(view.getByText('1:29:55')).toBeTruthy()
  })

  it('shows the signed cost of each option', async () => {
    const { view } = await renderSheet(hero())
    expect(view.getByText('+0:16')).toBeTruthy()
    expect(view.getByText('+0:20')).toBeTruthy()
    expect(view.getByText('+0:43')).toBeTruthy()
  })

  // Story 48 — inaction must be priced, not free.
  it('prices doing nothing as prominently as the alternatives', async () => {
    const { view } = await renderSheet(hero())
    expect(view.getByText('Skip it')).toBeTruthy()
    expect(view.getByText('1:31:20')).toBeTruthy()
    expect(view.getByText('+2:08')).toBeTruthy()
  })

  it('states the remaining skip margin', async () => {
    const { view } = await renderSheet(hero())
    expect(view.getByText('2 skips remaining')).toBeTruthy()
  })

  it('marks the recommended option', async () => {
    const { view } = await renderSheet(hero())
    expect(view.getByText('RECOMMENDED')).toBeTruthy()
  })

  // Story 50 — no trading one problem for a hidden one.
  it('names the second-order cost of each option', async () => {
    const { view } = await renderSheet(hero())
    expect(view.getByText('Recovery run moves to Wednesday evening.')).toBeTruthy()
    expect(
      view.getByText('Simulation moves to Saturday morning, before your 17:20 flight.'),
    ).toBeTruthy()
  })

  it('reports the chosen option when one is tapped', async () => {
    const user = userEvent.setup()
    const { props, view } = await renderSheet(hero())
    await user.press(view.getByText('Wed 06:30'))
    expect(props.onChoose).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'opt_wed_am' }),
    )
  })

  it('reports a skip when the do-nothing row is tapped', async () => {
    const user = userEvent.setup()
    const { props, view } = await renderSheet(hero())
    await user.press(view.getByText('Skip it'))
    expect(props.onSkip).toHaveBeenCalled()
  })

  it('shows the spoken brief as text so voice is additive, not required', async () => {
    const { view } = await renderSheet(hero())
    expect(
      view.getByText(/Tuesday's tempo run collides with the Acme kickoff/),
    ).toBeTruthy()
  })

  it('hides the play control when synthesis produced no audio', async () => {
    const { view } = await renderSheet(hero())
    expect(view.queryByText('▶ Play')).toBeNull()
  })

  it('shows the play control once audio exists', async () => {
    const withAudio = {
      ...hero(),
      voice: { ...hero().voice, audioUrl: 'https://cdn.test/brief.mp3' },
    }
    const { view } = await renderSheet(withAudio)
    expect(view.getByText('▶ Play')).toBeTruthy()
  })
})

describe('ConflictSheet — dead end', () => {
  // Story 59 — honest, not optimistic.
  it('says plainly that no option preserves the target', async () => {
    const { view } = await renderSheet(deadEnd())
    expect(view.getByText('No option preserves your target this week.')).toBeTruthy()
  })

  it('offers a target that is still reachable', async () => {
    const { view } = await renderSheet(deadEnd())
    expect(view.getByText('1:30:00 is still reachable.')).toBeTruthy()
  })

  it('still prices doing nothing', async () => {
    const { view } = await renderSheet(deadEnd())
    expect(view.getByText('1:31:08')).toBeTruthy()
  })

  it('warns when the target has no margin left', async () => {
    const noMargin = {
      ...deadEnd(),
      doNothing: { ...deadEnd().doNothing, skipBudgetRemaining: 0 },
    }
    const { view } = await renderSheet(noMargin)
    expect(view.getByText('No margin left against your target')).toBeTruthy()
  })
})

describe('ConflictSheet — free move', () => {
  // Scenario 3 in mock/README.md — the UI must not manufacture drama.
  it('reports a costless fix as no change rather than a signed zero', async () => {
    const { view } = await renderSheet(freeMove())
    expect(view.getByText('No change')).toBeTruthy()
    expect(view.queryByText('+0:00')).toBeNull()
  })

  it('shows a single option when only one exists', async () => {
    const { view } = await renderSheet(freeMove())
    expect(view.getByText('Mon 19:30')).toBeTruthy()
  })

  it('omits the tradeoff line when there is genuinely no tradeoff', async () => {
    const { view } = await renderSheet(freeMove())
    expect(view.queryByText(/moves to/)).toBeNull()
  })
})
