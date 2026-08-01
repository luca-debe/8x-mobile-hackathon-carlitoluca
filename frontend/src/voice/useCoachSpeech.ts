import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio'
import { cacheAudio } from './audioCache'
import { createVoiceClient, type VoiceClient, type VoiceFailure } from './elevenlabs'

/**
 * Speaking. SPEC.md stories 57 and 58.
 *
 * Story 57 — voice is strictly opt-in per interaction — is enforced structurally:
 * this hook has no autoplay path. Audio exists only after `speak()` is called,
 * and `speak()` only runs from a press handler. There is deliberately no
 * `useEffect` that synthesises on mount.
 *
 * Story 58 — the script is always visible as text — is the caller's job, but the
 * hook is shaped to make it easy: it takes the same string the UI renders, so
 * the spoken and written words cannot drift.
 *
 * `audioUrl` covers the spec's original arrangement, where the backend
 * pre-rendered the audio and sent a URL. When one is present it is played as-is
 * and no synthesis call happens; when it is null the script is synthesised here.
 */

export type SpeechState =
  | 'IDLE'
  /** Waiting on ElevenLabs. */
  | 'SYNTHESIZING'
  | 'PLAYING'
  /** Synthesis or playback failed. `failure` says why. */
  | 'UNAVAILABLE'

export interface CoachSpeech {
  state: SpeechState
  /** Set when `state` is UNAVAILABLE. Null otherwise. */
  failure: VoiceFailure | null
  /** False when nothing is configured — hide the play control entirely. */
  canSpeak: boolean
  speak: () => Promise<void>
  stop: () => void
}

export interface CoachSpeechOptions {
  /** The words. Spoken and displayed are the same string, by construction. */
  script: string
  /** Pre-rendered audio from the backend, when there is any. */
  audioUrl?: string | null
  /**
   * Names the cache file, so replaying one brief reuses one file. Pass something
   * stable per utterance — a conflict id, a digest id.
   */
  cacheKey: string
  /**
   * The athlete's `Preferences.voiceEnabled`. False hides the control: opting out
   * in settings must not merely mute a button that still looks live.
   */
  enabled?: boolean
  client?: VoiceClient
}

export function useCoachSpeech({
  script,
  audioUrl = null,
  cacheKey,
  enabled = true,
  client,
}: CoachSpeechOptions): CoachSpeech {
  const [state, setState] = useState<SpeechState>('IDLE')
  const [failure, setFailure] = useState<VoiceFailure | null>(null)

  const voice = useMemo(() => client ?? createVoiceClient(), [client])

  /**
   * The player is created lazily and held in a ref rather than via
   * `useAudioPlayer`: that hook wants a source at render time, and we do not have
   * one until after a synthesis call that only a press starts.
   */
  const playerRef = useRef<AudioPlayer | null>(null)
  /** Which URI the live player currently holds, so replays skip `replace`. */
  const loadedUriRef = useRef<string | null>(null)
  /** Synthesised audio survives re-renders, so one script costs one call. */
  const synthesizedUriRef = useRef<string | null>(null)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      playerRef.current?.remove()
      playerRef.current = null
      loadedUriRef.current = null
    }
  }, [])

  // A new script invalidates audio synthesised for the previous one.
  useEffect(() => {
    synthesizedUriRef.current = null
  }, [script, audioUrl])

  const canSpeak =
    enabled &&
    Boolean(script.trim()) &&
    (voice.config.mode !== 'DISABLED' || Boolean(audioUrl))

  const stop = useCallback(() => {
    playerRef.current?.pause()
    if (mountedRef.current) setState('IDLE')
  }, [])

  /**
   * Creates the player on first use and subscribes to completion immediately —
   * at creation rather than in an effect keyed on state, because a short
   * utterance can finish before an effect scheduled after `play()` ever runs,
   * which would leave the control stuck showing "stop".
   */
  const playerFor = useCallback((uri: string): AudioPlayer => {
    const existing = playerRef.current
    if (existing) {
      if (loadedUriRef.current !== uri) {
        existing.replace(uri)
        loadedUriRef.current = uri
      }
      return existing
    }

    const player = createAudioPlayer(uri)
    playerRef.current = player
    loadedUriRef.current = uri
    player.addListener('playbackStatusUpdate', (status) => {
      if (status.didJustFinish && mountedRef.current) setState('IDLE')
    })
    return player
  }, [])

  const speak = useCallback(async () => {
    if (!canSpeak || state === 'SYNTHESIZING') return

    // A second tap while speaking stops, rather than stacking a second voice.
    if (state === 'PLAYING') {
      stop()
      return
    }

    setFailure(null)

    let uri = audioUrl ?? synthesizedUriRef.current

    if (!uri) {
      setState('SYNTHESIZING')
      const result = await voice.synthesize(script)
      if (!mountedRef.current) return

      if (result.status === 'UNAVAILABLE') {
        setFailure(result.reason)
        setState('UNAVAILABLE')
        return
      }

      try {
        uri = cacheAudio(result.bytes, result.mimeType, cacheKey)
      } catch {
        // Out of storage, or a sandbox that refuses the write. Either way the
        // transcript is still on screen, which is the path that must never break.
        setFailure('BAD_PAYLOAD')
        setState('UNAVAILABLE')
        return
      }
      synthesizedUriRef.current = uri
    }

    // Speak over the silent switch: the athlete asked for this out loud, and a
    // play button that does nothing on a muted phone reads as a broken feature.
    await setAudioModeAsync({ playsInSilentMode: true }).catch(() => {})
    if (!mountedRef.current) return

    const player = playerFor(uri)
    // Replays start from the top. `seekTo` is async but ordering is preserved
    // natively, so there is nothing to await before `play`.
    void player.seekTo(0)
    player.play()
    setState('PLAYING')
  }, [audioUrl, cacheKey, canSpeak, playerFor, script, state, stop, voice])

  return { state, failure, canSpeak, speak, stop }
}
