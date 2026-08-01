import type { Goal, Preferences, ResolutionOption, ResolveResponse, Session } from '@/domain/contract'
import { createPlanStore } from './store'

const preferences: Preferences = {
  timezone: 'Europe/Berlin',
  weekday: { earliestStart: '06:00', latestEnd: '21:30' },
  weekend: { earliestStart: '07:30', latestEnd: '19:00' },
  maxSessionsPerWeek: 6,
  pinnedSessionIds: [],
  voiceEnabled: true,
}

const goal: Goal = {
  id: 'goal',
  raceType: 'HYROX',
  raceName: 'HYROX Berlin',
  raceDate: '2026-09-27',
  targetTimeSeconds: 5340,
  currentProjectedTimeSeconds: 5352,
  confidence: 0.74,
  skipBudgetRemaining: 3,
}

const tempo: Session = {
  id: 'ses_tempo',
  kind: 'SESSION',
  mobility: 'MOVABLE',
  title: '10km Tempo Run',
  start: '2026-08-04T19:00:00+02:00',
  end: '2026-08-04T20:15:00+02:00',
  discipline: 'RUN',
  sessionType: 'TEMPO',
  status: 'IN_CONFLICT',
  durationMinutes: 75,
  distanceKm: 10,
  load: 82,
  goalContribution: 0.07,
  fidelity: 1,
  constraints: {
    minHoursFromHardSession: 48,
    requiresLocation: 'OUTDOOR',
    earliestStart: '06:00',
    latestEnd: '20:30',
    minDurationMinutes: 50,
  },
  description: '',
  completedFrom: null,
}

const conflict: ResolveResponse = {
  conflictId: 'cft',
  detectedAt: '2026-08-01T09:12:00+02:00',
  sessionId: 'ses_tempo',
  reason: 'OVERLAP',
  doNothing: {
    projectedTimeSeconds: 5480,
    deltaSeconds: 128,
    confidenceDelta: -0.06,
    skipBudgetRemaining: 2,
  },
  options: [],
  revisedTargetSeconds: null,
  voice: { script: '', audioUrl: null, durationMs: null, voiceId: null },
}

const option: ResolutionOption = {
  id: 'opt_wed_am',
  rank: 1,
  label: 'Wed 06:30',
  proposedStart: '2026-08-05T06:30:00+02:00',
  durationMinutes: 75,
  fidelity: 1,
  projectedTimeSeconds: 5368,
  deltaSeconds: 16,
  tradeoff: 'Recovery run moves to Wednesday evening.',
  sideEffects: [],
  recommended: true,
}

/** Thursday simulation — the hard session other slots must stay clear of. */
const hardOnThursday: Session = {
  ...tempo,
  id: 'ses_sim',
  status: 'PLANNED',
  load: 96,
  start: '2026-08-06T18:00:00+02:00',
  end: '2026-08-06T19:30:00+02:00',
}

/** Same tempo, but parked in a slot with no violations. */
const cleanTempo: Session = {
  ...tempo,
  status: 'PLANNED',
  start: '2026-08-03T06:30:00+02:00',
  end: '2026-08-03T07:45:00+02:00',
}

const build = (sessions: Session[] = [tempo]) =>
  createPlanStore({ sessions, commitments: [], goal, preferences })

describe('moveSession', () => {
  it('applies the move immediately without waiting for the resolver', () => {
    const store = build()
    store.getState().moveSession('ses_tempo', new Date('2026-08-05T06:30:00+02:00'))
    const moved = store.getState().sessions[0]!
    expect(new Date(moved.start).getHours()).toBe(6)
    expect(new Date(moved.end).getHours()).toBe(7)
  })

  it('leaves the projection unchanged for a valid slot', () => {
    const store = build()
    store.getState().moveSession('ses_tempo', new Date('2026-08-05T06:30:00+02:00'))
    expect(store.getState().goal.currentProjectedTimeSeconds).toBe(5352)
  })

  it('charges the projection when a move breaks recovery', () => {
    // Starts clean on Monday (83h clear of Thursday's simulation), moves to
    // Wednesday (35h clear) — a real degradation, so a real cost.
    const store = build([cleanTempo, hardOnThursday])
    store.getState().moveSession('ses_tempo', new Date('2026-08-05T06:30:00+02:00'))
    expect(store.getState().goal.currentProjectedTimeSeconds).toBeGreaterThan(5352)
  })

  it('costs nothing to move between two equally compromised slots', () => {
    // Both Tuesday 19:00 and Wednesday 06:30 sit inside the 48h shadow of
    // Thursday's simulation. The session is no worse off, so neither is the
    // projection.
    const store = build([tempo, hardOnThursday])
    store.getState().moveSession('ses_tempo', new Date('2026-08-05T06:30:00+02:00'))
    expect(store.getState().goal.currentProjectedTimeSeconds).toBe(5352)
  })

  it('shortens the session when a reduced duration is supplied', () => {
    const store = build()
    store.getState().moveSession('ses_tempo', new Date('2026-08-05T06:30:00+02:00'), 55)
    expect(store.getState().sessions[0]!.durationMinutes).toBe(55)
  })

  it('clears the conflict status once the session has been moved', () => {
    const store = build()
    store.getState().moveSession('ses_tempo', new Date('2026-08-05T06:30:00+02:00'))
    expect(store.getState().sessions[0]!.status).toBe('MOVED')
  })

  it('ignores a move for an unknown session', () => {
    const store = build()
    store.getState().moveSession('ses_nope', new Date('2026-08-05T06:30:00+02:00'))
    expect(store.getState().sessions[0]!.start).toBe(tempo.start)
  })

  describe('repeated moves', () => {
    // Regression: the projection used to ADD the absolute cost of each
    // destination slot, so a move out of a bad slot and back again inflated
    // the number permanently instead of returning it.
    it('returns the projection to its original value when a move is reversed', () => {
      const store = build([cleanTempo, hardOnThursday])
      const original = store.getState().goal.currentProjectedTimeSeconds

      store.getState().moveSession('ses_tempo', new Date('2026-08-05T06:30:00+02:00'))
      store.getState().commitMove()
      expect(store.getState().goal.currentProjectedTimeSeconds).toBeGreaterThan(original)

      store.getState().moveSession('ses_tempo', new Date(cleanTempo.start))
      expect(store.getState().goal.currentProjectedTimeSeconds).toBe(original)
    })

    it('does not compound when the same session is moved repeatedly between clean slots', () => {
      const store = build()
      const original = store.getState().goal.currentProjectedTimeSeconds

      for (const day of ['05', '06', '07'] as const) {
        store.getState().moveSession('ses_tempo', new Date(`2026-08-${day}T06:30:00+02:00`))
        store.getState().commitMove()
      }

      expect(store.getState().goal.currentProjectedTimeSeconds).toBe(original)
    })

    it('charges the cost once, not once per move, when landing in the same bad slot twice', () => {
      const store = build([cleanTempo, hardOnThursday])
      const badSlot = new Date('2026-08-05T06:30:00+02:00')

      store.getState().moveSession('ses_tempo', badSlot)
      store.getState().commitMove()
      const afterFirst = store.getState().goal.currentProjectedTimeSeconds

      store.getState().moveSession('ses_tempo', badSlot)
      expect(store.getState().goal.currentProjectedTimeSeconds).toBe(afterFirst)
    })
  })
})

describe('rejectMove', () => {
  it('restores the plan to its state before the move', () => {
    const store = build()
    store.getState().moveSession('ses_tempo', new Date('2026-08-05T06:30:00+02:00'))
    store.getState().rejectMove('That slot is no longer free.')

    expect(store.getState().sessions[0]!.start).toBe(tempo.start)
    expect(store.getState().sessions[0]!.status).toBe('IN_CONFLICT')
  })

  it('restores the projection alongside the session', () => {
    const store = build([cleanTempo, hardOnThursday])
    store.getState().moveSession('ses_tempo', new Date('2026-08-05T06:30:00+02:00'))
    expect(store.getState().goal.currentProjectedTimeSeconds).toBeGreaterThan(5352)
    store.getState().rejectMove('Rejected.')
    expect(store.getState().goal.currentProjectedTimeSeconds).toBe(5352)
  })

  it('surfaces the rejection reason as a toast', () => {
    const store = build()
    store.getState().moveSession('ses_tempo', new Date('2026-08-05T06:30:00+02:00'))
    store.getState().rejectMove('That slot is no longer free.')
    expect(store.getState().toast?.message).toBe('That slot is no longer free.')
  })

  it('does nothing when there is no move to roll back', () => {
    const store = build()
    store.getState().rejectMove('Rejected.')
    expect(store.getState().toast).toBeNull()
    expect(store.getState().sessions[0]!.start).toBe(tempo.start)
  })

  it('cannot roll back a move the resolver already confirmed', () => {
    const store = build()
    store.getState().moveSession('ses_tempo', new Date('2026-08-05T06:30:00+02:00'))
    store.getState().commitMove()
    store.getState().rejectMove('Too late.')
    expect(new Date(store.getState().sessions[0]!.start).getHours()).toBe(6)
  })
})

describe('undo', () => {
  it('restores the previous placement', () => {
    const store = build()
    store.getState().moveSession('ses_tempo', new Date('2026-08-05T06:30:00+02:00'))
    store.getState().undo()
    expect(store.getState().sessions[0]!.start).toBe(tempo.start)
  })

  it('confirms the undo with a toast', () => {
    const store = build()
    store.getState().moveSession('ses_tempo', new Date('2026-08-05T06:30:00+02:00'))
    store.getState().undo()
    expect(store.getState().toast?.message).toBe('Move undone.')
  })

  it('is not repeatable — a single move has a single rollback point', () => {
    const store = build()
    store.getState().moveSession('ses_tempo', new Date('2026-08-05T06:30:00+02:00'))
    store.getState().undo()
    store.getState().dismissToast()
    store.getState().undo()
    expect(store.getState().toast).toBeNull()
  })

  // Dismissing the toast withdraws the undo offer, so it must withdraw the
  // rollback point too — otherwise a later undo reverts a move the user is no
  // longer being offered an undo for.
  it('is no longer available once the toast has been dismissed', () => {
    const store = build()
    store.getState().moveSession('ses_tempo', new Date('2026-08-05T06:30:00+02:00'))
    store.getState().dismissToast()
    store.getState().undo()
    expect(new Date(store.getState().sessions[0]!.start).getHours()).toBe(6)
  })
})

describe('applyOption', () => {
  const withConflict = () => {
    const store = build()
    store.getState().setConflict(conflict)
    return store
  }

  it('moves the session to the proposed slot', () => {
    const store = withConflict()
    store.getState().applyOption(option)
    expect(store.getState().sessions[0]!.start).toBe(
      new Date('2026-08-05T06:30:00+02:00').toISOString(),
    )
  })

  it('takes the resolver projection verbatim rather than adding a local estimate', () => {
    const store = withConflict()
    store.getState().applyOption(option)
    expect(store.getState().goal.currentProjectedTimeSeconds).toBe(5368)
  })

  it('records reduced fidelity when the option is a shortened session', () => {
    const store = withConflict()
    store.getState().applyOption({ ...option, fidelity: 0.8, durationMinutes: 55 })
    expect(store.getState().sessions[0]!.fidelity).toBe(0.8)
  })

  it('closes the conflict', () => {
    const store = withConflict()
    store.getState().applyOption(option)
    expect(store.getState().activeConflict).toBeNull()
  })

  it('offers an undo on the confirmation toast', () => {
    const store = withConflict()
    store.getState().applyOption(option)
    expect(store.getState().toast).toEqual({ message: 'Moved to Wed 06:30.', undoable: true })
  })

  it('is undoable back to the pre-resolution projection', () => {
    const store = withConflict()
    store.getState().applyOption(option)
    store.getState().undo()
    expect(store.getState().goal.currentProjectedTimeSeconds).toBe(5352)
    expect(store.getState().sessions[0]!.start).toBe(tempo.start)
  })

  it('does nothing when no conflict is open', () => {
    const store = build()
    store.getState().applyOption(option)
    expect(store.getState().sessions[0]!.start).toBe(tempo.start)
  })
})

describe('skipSession', () => {
  it('takes the do-nothing cost from the resolver', () => {
    const store = build()
    store.getState().setConflict(conflict)
    store.getState().skipSession('ses_tempo')
    expect(store.getState().goal.currentProjectedTimeSeconds).toBe(5480)
  })

  it('decrements the skip budget to the value the resolver reported', () => {
    const store = build()
    store.getState().setConflict(conflict)
    store.getState().skipSession('ses_tempo')
    expect(store.getState().goal.skipBudgetRemaining).toBe(2)
  })

  it('decrements the budget locally when skipping outside a conflict', () => {
    const store = build()
    store.getState().skipSession('ses_tempo')
    expect(store.getState().goal.skipBudgetRemaining).toBe(2)
  })

  it('never drives the skip budget negative', () => {
    const store = createPlanStore({
      sessions: [tempo],
      commitments: [],
      goal: { ...goal, skipBudgetRemaining: 0 },
      preferences,
    })
    store.getState().skipSession('ses_tempo')
    expect(store.getState().goal.skipBudgetRemaining).toBe(0)
  })

  it('marks the session skipped', () => {
    const store = build()
    store.getState().skipSession('ses_tempo')
    expect(store.getState().sessions[0]!.status).toBe('SKIPPED')
  })
})

describe('markComplete', () => {
  it('marks the session completed and records it as a manual correction', () => {
    const store = build()
    store.getState().markComplete('ses_tempo')
    expect(store.getState().sessions[0]!.status).toBe('COMPLETED')
    expect(store.getState().sessions[0]!.completedFrom).toBe('MANUAL')
  })
})
