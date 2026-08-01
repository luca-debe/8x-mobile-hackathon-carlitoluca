import { useCallback, useEffect, useRef, useState } from 'react'
import type { VoiceInput, VoiceInputState } from './useVoiceInput'

/**
 * A microphone that isn't one.
 *
 * With no ElevenLabs key configured the real voice layer reports `canRecord:
 * false`, which is correct and which also leaves the coach room with a dead
 * orb — the wrong thing to hand a room full of people. This stands in for the
 * recorder: it holds the LISTENING state for as long as the athlete holds it,
 * then returns a scripted line as if it had been transcribed.
 *
 * It plugs into `useCoachTurn`'s existing `voiceInput` injection point, which
 * exists so the loop can be driven without a microphone in tests. Everything
 * downstream — the transcript on screen, the request across the seam, the
 * fixture answer — is the real path. Only the words are canned.
 *
 * The scripts are chosen to hit distinct `mock/coach.json` exchanges, so tapping
 * the orb three times shows a proposal, a reschedule, and a no-change rather
 * than the same answer three times.
 */

export const DEMO_TRANSCRIPTS = [
  'My knee felt off on the tempo yesterday, sort of a dull ache on the outside.',
  "I'm in Munich Thursday for a client thing, all day.",
  'I slept badly last night, maybe four hours.',
] as const

/** Long enough to read as work, short enough not to stall a demo. */
const TRANSCRIBE_MS = 700

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export function useDemoVoiceInput(): VoiceInput {
  const [state, setState] = useState<VoiceInputState>('IDLE')
  const [transcript, setTranscript] = useState<string | null>(null)
  const [level, setLevel] = useState(0)
  const turnRef = useRef(0)

  /**
   * A stand-in level, so the orb still moves while the stand-in "listens".
   * Two detuned sines rather than random noise: speech rises and falls in
   * phrases, and a jitter that never settles reads as a broken meter.
   */
  useEffect(() => {
    if (state !== 'RECORDING') {
      setLevel(0)
      return
    }
    const started = Date.now()
    const timer = setInterval(() => {
      const t = (Date.now() - started) / 1000
      const wave = Math.sin(t * 7.3) * 0.32 + Math.sin(t * 2.9) * 0.26
      setLevel(Math.max(0.08, Math.min(1, 0.45 + wave)))
    }, 80)
    return () => clearInterval(timer)
  }, [state])

  const start = useCallback(async () => {
    setTranscript(null)
    setState('RECORDING')
    return true
  }, [])

  const stop = useCallback(async () => {
    setState('TRANSCRIBING')
    await sleep(TRANSCRIBE_MS)

    const text = DEMO_TRANSCRIPTS[turnRef.current % DEMO_TRANSCRIPTS.length]!
    turnRef.current += 1

    setTranscript(text)
    setState('READY')
    return text
  }, [])

  const reset = useCallback(() => {
    setTranscript(null)
    setState('IDLE')
  }, [])

  return {
    state,
    transcript,
    failure: null,
    permissionDenied: false,
    canRecord: true,
    level,
    start,
    stop,
    reset,
  }
}
