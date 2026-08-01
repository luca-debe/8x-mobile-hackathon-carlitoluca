import { create } from 'zustand'
import type {
  Commitment,
  Goal,
  Preferences,
  ResolutionOption,
  ResolveResponse,
  Session,
} from '@/domain/contract'
import type { ProposedChange } from '@shared/coach'
import { applyProposedFields } from '@/integration/calendarAdapter'
import { evaluateSlot } from './constraints'
import { estimateDelta } from './projection'

/**
 * Plan state, optimistic reschedule, and rollback.
 *
 * Every user action applies immediately and locally. The resolver is
 * consulted after the fact; if it disagrees, we restore the snapshot taken
 * before the move and surface a toast. The user never waits on a round trip.
 * SPEC.md § stories 53, 54, 74.
 */

export interface Toast {
  message: string
  /** Present when the toast offers an undo. */
  undoable: boolean
}

interface Snapshot {
  sessions: Session[]
  goal: Goal
}

export interface PlanState {
  sessions: Session[]
  commitments: Commitment[]
  goal: Goal
  preferences: Preferences
  activeConflict: ResolveResponse | null
  toast: Toast | null
  /** State captured before the most recent optimistic mutation. */
  snapshot: Snapshot | null

  moveSession: (sessionId: string, start: Date, durationMinutes?: number) => void
  /** The resolver agreed. Discard the rollback point. */
  commitMove: () => void
  /** The resolver disagreed. Restore and explain. */
  rejectMove: (message: string) => void
  undo: () => void
  dismissToast: () => void

  markComplete: (sessionId: string) => void
  setConflict: (conflict: ResolveResponse | null) => void
  applyOption: (option: ResolutionOption) => void
  skipSession: (sessionId: string) => void
  /**
   * Apply an approved coach proposal. Returns the number of changes that
   * landed — a proposal naming a session this device does not have applies
   * nothing, and the caller has to be able to say so rather than claim success.
   */
  applyCoachChanges: (changes: ProposedChange[]) => number
}

export interface PlanSeed {
  sessions: Session[]
  commitments: Commitment[]
  goal: Goal
  preferences: Preferences
}

const MINUTE_MS = 60_000

const withMovedSession = (
  sessions: Session[],
  sessionId: string,
  start: Date,
  durationMinutes: number,
): Session[] =>
  sessions.map((s) =>
    s.id === sessionId
      ? {
          ...s,
          start: start.toISOString(),
          end: new Date(start.getTime() + durationMinutes * MINUTE_MS).toISOString(),
          durationMinutes,
          status: s.status === 'IN_CONFLICT' ? ('MOVED' as const) : s.status,
        }
      : s,
  )

/**
 * Store factory. Tests build isolated instances; the app builds one from the
 * mock fixtures. Never a module-level singleton — that leaks state between
 * tests and makes ordering matter.
 */
export const createPlanStore = (seed: PlanSeed) =>
  create<PlanState>((set, get) => ({
    sessions: seed.sessions,
    commitments: seed.commitments,
    goal: seed.goal,
    preferences: seed.preferences,
    activeConflict: null,
    toast: null,
    snapshot: null,

    moveSession: (sessionId, start, durationMinutes) => {
      const state = get()
      const session = state.sessions.find((s) => s.id === sessionId)
      if (!session) return

      const duration = durationMinutes ?? session.durationMinutes

      const costAt = (proposedStart: Date, minutes: number) =>
        estimateDelta(
          session,
          evaluateSlot({
            session,
            proposedStart,
            durationMinutes: minutes,
            commitments: state.commitments,
            otherSessions: state.sessions,
            preferences: state.preferences,
          }),
        )

      // `estimateDelta` is the ABSOLUTE cost of occupying a slot, not a
      // difference. Adding it outright would compound: moving a session out of
      // a bad slot and back again would inflate the projection permanently
      // instead of returning it. The change in cost is the difference between
      // where the session is going and where it currently sits.
      const delta =
        costAt(start, duration) -
        costAt(new Date(session.start), session.durationMinutes)

      set({
        snapshot: { sessions: state.sessions, goal: state.goal },
        sessions: withMovedSession(state.sessions, sessionId, start, duration),
        goal: {
          ...state.goal,
          currentProjectedTimeSeconds: state.goal.currentProjectedTimeSeconds + delta,
        },
      })
    },

    commitMove: () => set({ snapshot: null }),

    rejectMove: (message) => {
      const { snapshot } = get()
      if (!snapshot) return
      set({
        sessions: snapshot.sessions,
        goal: snapshot.goal,
        snapshot: null,
        toast: { message, undoable: false },
      })
    },

    undo: () => {
      const { snapshot } = get()
      if (!snapshot) return
      set({
        sessions: snapshot.sessions,
        goal: snapshot.goal,
        snapshot: null,
        toast: { message: 'Move undone.', undoable: false },
      })
    },

    // Dismissing the toast retires the undo affordance, so the rollback point
    // goes with it. Leaving the snapshot armed would let a later `undo` revert
    // a move the user stopped being offered an undo for.
    dismissToast: () => set({ toast: null, snapshot: null }),

    markComplete: (sessionId) =>
      set((state) => ({
        sessions: state.sessions.map((s) =>
          s.id === sessionId
            ? { ...s, status: 'COMPLETED' as const, completedFrom: 'MANUAL' as const }
            : s,
        ),
      })),

    setConflict: (conflict) => set({ activeConflict: conflict }),

    applyOption: (option) => {
      const state = get()
      const conflict = state.activeConflict
      if (!conflict) return

      const session = state.sessions.find((s) => s.id === conflict.sessionId)
      if (!session) return

      set({
        snapshot: { sessions: state.sessions, goal: state.goal },
        sessions: withMovedSession(
          state.sessions,
          conflict.sessionId,
          new Date(option.proposedStart),
          option.durationMinutes,
        ).map((s) =>
          s.id === conflict.sessionId ? { ...s, fidelity: option.fidelity } : s,
        ),
        // The resolver's number is authoritative — it replaces the local
        // estimate outright rather than being added to it.
        goal: {
          ...state.goal,
          currentProjectedTimeSeconds: option.projectedTimeSeconds,
        },
        activeConflict: null,
        toast: { message: `Moved to ${option.label}.`, undoable: true },
      })
    },

    skipSession: (sessionId) => {
      const state = get()
      const conflict = state.activeConflict
      set({
        snapshot: { sessions: state.sessions, goal: state.goal },
        sessions: state.sessions.map((s) =>
          s.id === sessionId ? { ...s, status: 'SKIPPED' as const } : s,
        ),
        goal: {
          ...state.goal,
          currentProjectedTimeSeconds:
            conflict?.doNothing.projectedTimeSeconds ??
            state.goal.currentProjectedTimeSeconds,
          skipBudgetRemaining:
            conflict?.doNothing.skipBudgetRemaining ??
            Math.max(0, state.goal.skipBudgetRemaining - 1),
        },
        activeConflict: null,
        toast: { message: 'Session skipped.', undoable: true },
      })
    },

    applyCoachChanges: (changes) => {
      const state = get()
      const byId = new Map(changes.map((c) => [c.trainingEventId, c]))

      let applied = 0
      const sessions = state.sessions.map((session) => {
        const change = byId.get(session.id)
        if (!change) return session
        applied += 1
        return applyProposedFields(session, change.after)
      })

      // Nothing matched. Leave the plan and the rollback point alone: arming an
      // undo for a change that never happened would revert the previous one.
      if (applied === 0) return 0

      set({
        snapshot: { sessions: state.sessions, goal: state.goal },
        sessions,
        toast: {
          message: applied === 1 ? 'Change applied.' : `${applied} changes applied.`,
          undoable: true,
        },
      })

      return applied
    },
  }))

export type PlanStoreApi = ReturnType<typeof createPlanStore>
