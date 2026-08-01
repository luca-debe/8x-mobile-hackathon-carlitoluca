import { useCallback, useMemo, useRef, useState } from 'react'
import type { CoachOutcome } from '@shared/coach'
import { formatIsoDate } from '@/format/dates'
import { now as clockNow } from '@/runtime/clock'
import { useVoiceInput, type VoiceInput } from '@/voice/useVoiceInput'
import type { VoiceFailure } from '@/voice/elevenlabs'
import type { VoiceClient } from '@/voice/elevenlabs'
import type { CoachDegradedReason, CoachResult } from './client'

/**
 * One coach turn, end to end.
 *
 * Athlete speaks → ElevenLabs transcribes on the device → the text crosses the
 * seam as `CoachRequest.feedback` → the backend's Claude tool loop answers with
 * a proposal → the reply comes back as prose the device can synthesise.
 *
 * The two halves are deliberately separable. `submit` takes text and does not
 * care where it came from, so the typed path is not a lesser one: SPEC.md
 * story 58 makes voice an affordance rather than a requirement, which only holds
 * if the keyboard reaches exactly the same code.
 *
 * Composed as a hook rather than assembled inside the component so the loop can
 * be tested without a microphone.
 */

export type CoachTurnState =
  | 'IDLE'
  /** Microphone open. */
  | 'LISTENING'
  /** Waiting on ElevenLabs. */
  | 'TRANSCRIBING'
  /** Waiting on the backend's tool loop. */
  | 'THINKING'
  /** `outcome` holds the answer. */
  | 'ANSWERED'
  /** `failure` says which half broke. */
  | 'FAILED'

export type CoachTurnFailure =
  /** Nothing was heard, or transcription failed. */
  | 'NOT_UNDERSTOOD'
  /** The backend answered with something unusable and no fixture covered it. */
  | 'NO_ANSWER'

export interface CoachTurn {
  state: CoachTurnState
  /** What we heard. Shown before it is acted on, and kept while answering. */
  feedback: string | null
  outcome: CoachOutcome | null
  failure: CoachTurnFailure | null
  /** Set when the answer came from a fixture rather than the backend. */
  degradedReason: CoachDegradedReason | null
  /** False when the microphone is unavailable — the typed path still works. */
  canListen: boolean
  /** Microphone level, 0..1, while LISTENING. Zero otherwise. */
  level: number
  /**
   * Why the ear failed, when it did. Distinct from `failure`, which says which
   * HALF broke: this says whether the key is missing, the request was refused,
   * or the athlete tapped the mic and said nothing. A demo with a bad key and a
   * demo with a silent room look identical without it.
   */
  voiceFailure: VoiceFailure | null
  /** True after the OS refused the microphone. */
  permissionDenied: boolean
  /** Open the microphone. */
  listen: () => Promise<void>
  /** Close the microphone, transcribe, and send in one step. */
  finish: () => Promise<void>
  /** Send text straight to the backend. The keyboard path. */
  submit: (feedback: string) => Promise<void>
  reset: () => void
}

export interface CoachTurnOptions {
  /** Anything shaped like `createCoachClient(...)`. */
  coach: { send: (request: { feedback: string; today: string }) => Promise<CoachResult> }
  voiceClient?: VoiceClient
  /** Injected in tests. Defaults to the app clock. */
  today?: Date
  /** Injected in tests, so the loop can run without a microphone. */
  voiceInput?: VoiceInput
}

export function useCoachTurn({
  coach,
  voiceClient,
  today,
  voiceInput,
}: CoachTurnOptions): CoachTurn {
  const [state, setState] = useState<CoachTurnState>('IDLE')
  const [feedback, setFeedback] = useState<string | null>(null)
  const [outcome, setOutcome] = useState<CoachOutcome | null>(null)
  const [failure, setFailure] = useState<CoachTurnFailure | null>(null)
  const [degradedReason, setDegradedReason] = useState<CoachDegradedReason | null>(null)

  // The hook must run unconditionally; `voiceInput` overrides its result rather
  // than replacing the call, so injecting one does not change hook order.
  const own = useVoiceInput({ client: voiceClient })
  const voice = voiceInput ?? own

  /** Guards a double tap on finish while a request is already in flight. */
  const busyRef = useRef(false)

  const day = useMemo(() => formatIsoDate(today ?? clockNow()), [today])

  const reset = useCallback(() => {
    setFeedback(null)
    setOutcome(null)
    setFailure(null)
    setDegradedReason(null)
    setState('IDLE')
    voice.reset()
  }, [voice])

  const submit = useCallback(
    async (text: string) => {
      const trimmed = text.trim()
      if (!trimmed || busyRef.current) return

      busyRef.current = true
      setFeedback(trimmed)
      setFailure(null)
      setState('THINKING')

      try {
        const result = await coach.send({ feedback: trimmed, today: day })

        if (!result.outcome) {
          setFailure('NO_ANSWER')
          setState('FAILED')
          return
        }

        setOutcome(result.outcome)
        // Recorded honestly even on the fixture path, so the UI can say the
        // answer did not come from the planner if it ever needs to.
        setDegradedReason(result.degradedReason)
        setState('ANSWERED')
      } finally {
        busyRef.current = false
      }
    },
    [coach, day],
  )

  const listen = useCallback(async () => {
    setOutcome(null)
    setFeedback(null)
    setFailure(null)
    setState('LISTENING')

    // A refused permission has to walk the state back out of LISTENING, or the
    // UI sits on a live-looking microphone that is not recording anything.
    const opened = await voice.start()
    if (!opened) {
      setFailure('NOT_UNDERSTOOD')
      setState('FAILED')
    }
  }, [voice])

  const finish = useCallback(async () => {
    if (busyRef.current) return

    setState('TRANSCRIBING')
    const text = await voice.stop()

    if (!text) {
      setFailure('NOT_UNDERSTOOD')
      setState('FAILED')
      return
    }

    await submit(text)
  }, [submit, voice])

  return {
    state,
    feedback,
    outcome,
    failure,
    degradedReason,
    canListen: voice.canRecord,
    level: voice.level,
    voiceFailure: voice.failure,
    permissionDenied: voice.permissionDenied,
    listen,
    finish,
    submit,
    reset,
  }
}
