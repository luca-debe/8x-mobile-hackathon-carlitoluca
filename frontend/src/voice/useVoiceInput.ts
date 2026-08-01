import { useCallback, useMemo, useRef, useState } from 'react'
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio'
import { createVoiceClient, type VoiceClient, type VoiceFailure } from './elevenlabs'

/**
 * Listening. The input half of the coach loop.
 *
 * Records what the athlete says, sends it to ElevenLabs for transcription, and
 * hands back plain text. That text is the `feedback` string the backend's Claude
 * tool loop consumes — see `shared/coach.ts`. No audio crosses the seam.
 *
 * Transcription is not silent: `transcript` is exposed so the UI can show the
 * words before they are acted on. Story 58's reasoning applies in this direction
 * too — an athlete must be able to see that "knee felt off" was not heard as
 * "knee felt fine" before a plan changes because of it.
 */

export type VoiceInputState =
  | 'IDLE'
  /** Microphone open. */
  | 'RECORDING'
  /** Waiting on ElevenLabs. */
  | 'TRANSCRIBING'
  /** Words are in `transcript`, ready to send. */
  | 'READY'
  /** `failure` says why. */
  | 'UNAVAILABLE'

export interface VoiceInput {
  state: VoiceInputState
  /** The transcribed words. Null until a transcription succeeds. */
  transcript: string | null
  /** True when the microphone permission was refused, so the UI can say so. */
  permissionDenied: boolean
  /** False when nothing is configured — hide the mic entirely. */
  canRecord: boolean
  /**
   * How loud the microphone is hearing, 0..1, updated while RECORDING.
   * Zero in every other state. The orb reads it, which is the difference
   * between an animation that plays and one that is actually listening.
   */
  level: number
  /** Set when the last attempt failed, so the UI can say which half broke. */
  failure: VoiceFailure | null
  /**
   * Opens the microphone. Resolves false when it did not open — refused
   * permission, or voice not configured — so a caller driving a larger state
   * machine does not have to read stale state to find out.
   */
  start: () => Promise<boolean>
  /** Stops the microphone and transcribes. Resolves with the text, or null. */
  stop: () => Promise<string | null>
  /** Back to IDLE, dropping the last transcript. */
  reset: () => void
}

export interface VoiceInputOptions {
  client?: VoiceClient
}

export function useVoiceInput({ client }: VoiceInputOptions = {}): VoiceInput {
  const [state, setState] = useState<VoiceInputState>('IDLE')
  const [transcript, setTranscript] = useState<string | null>(null)
  const [failure, setFailure] = useState<VoiceFailure | null>(null)
  const [permissionDenied, setPermissionDenied] = useState(false)

  const voice = useMemo(() => client ?? createVoiceClient(), [client])

  // Metering is off in the preset. It costs nothing and it is the only way the
  // orb can react to a voice rather than to a timer.
  const recorder = useAudioRecorder({
    ...RecordingPresets.HIGH_QUALITY,
    isMeteringEnabled: true,
  })
  const recorderState = useAudioRecorderState(recorder, METER_INTERVAL_MS)

  /**
   * `state` is read inside callbacks that a press handler fires twice in quick
   * succession. A ref makes the guard see the current value rather than the one
   * captured when the callback was built.
   */
  const stateRef = useRef<VoiceInputState>('IDLE')
  const advance = useCallback((next: VoiceInputState) => {
    stateRef.current = next
    setState(next)
  }, [])

  const canRecord = voice.config.mode !== 'DISABLED'

  const reset = useCallback(() => {
    setTranscript(null)
    setFailure(null)
    advance('IDLE')
  }, [advance])

  const start = useCallback(async (): Promise<boolean> => {
    if (!canRecord) {
      setFailure('NOT_CONFIGURED')
      advance('UNAVAILABLE')
      return false
    }
    if (stateRef.current === 'RECORDING') return true

    setFailure(null)
    setTranscript(null)

    const permission = await requestRecordingPermissionsAsync()
    if (!permission.granted) {
      setPermissionDenied(true)
      advance('UNAVAILABLE')
      return false
    }
    setPermissionDenied(false)

    // iOS will not open the microphone until the session allows recording.
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true })

    await recorder.prepareToRecordAsync()
    recorder.record()
    advance('RECORDING')
    return true
  }, [advance, canRecord, recorder])

  const stop = useCallback(async (): Promise<string | null> => {
    if (stateRef.current !== 'RECORDING') return null

    await recorder.stop()
    // Hand the audio session back, or playback of the coach's reply comes out of
    // the earpiece instead of the speaker on iOS.
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true })

    const uri = recorder.uri
    if (!uri) {
      setFailure('EMPTY_INPUT')
      advance('UNAVAILABLE')
      return null
    }

    advance('TRANSCRIBING')
    const result = await voice.transcribe({
      uri,
      // The preset records `.m4a` on both platforms; ElevenLabs sniffs the
      // format from the filename, so the extension has to match the container.
      name: 'feedback.m4a',
      mimeType: 'audio/m4a',
    })

    if (result.status === 'UNAVAILABLE') {
      setFailure(result.reason)
      advance('UNAVAILABLE')
      return null
    }

    setTranscript(result.text)
    advance('READY')
    return result.text
  }, [advance, recorder, voice])

  const level =
    state === 'RECORDING' ? normaliseMeter(recorderState.metering) : 0

  return {
    state,
    transcript,
    failure,
    permissionDenied,
    canRecord,
    level,
    start,
    stop,
    reset,
  }
}

/** Fast enough to track speech, slow enough not to thrash React. */
const METER_INTERVAL_MS = 80

/**
 * Metering arrives in dBFS: 0 is clipping and anything under about -50 is a
 * quiet room. Mapping that window onto 0..1 keeps ordinary speech in the top
 * two-thirds, where a viewer can actually see the difference; a linear map of
 * the full -160..0 range would leave a talking human barely off the floor.
 */
export function normaliseMeter(metering: number | undefined): number {
  if (metering === undefined || Number.isNaN(metering)) return 0
  const FLOOR = -50
  return Math.max(0, Math.min(1, (metering - FLOOR) / -FLOOR))
}
