/**
 * How the app reaches ElevenLabs. SPEC.md § Modules (`voice/`).
 *
 * Two transports, one client. In `DIRECT` mode the device calls ElevenLabs with
 * an API key compiled into the bundle; in `PROXY` mode it calls our own backend,
 * which holds the key and forwards. Everything downstream of `resolveVoiceConfig`
 * is written against the resolved config, so switching transports is an env
 * change and not a code change.
 *
 * `DIRECT` is the hackathon default because it needs nothing from the backend.
 * It ships the key to anyone who unzips the bundle, which is acceptable for a
 * demo key and not acceptable for a real one — hence `PROXY` taking precedence
 * whenever a proxy URL is set, so the safer mode wins by configuration rather
 * than by remembering to also unset the key.
 *
 * A missing key is not an error. `DISABLED` is a first-class mode: SPEC.md
 * § Further Notes requires every path to work with no audio at all, so an
 * unconfigured voice layer degrades to transcript-only instead of throwing.
 */

export type VoiceMode =
  /** Device → ElevenLabs, key in the bundle. */
  | 'DIRECT'
  /** Device → our backend → ElevenLabs, key on the server. */
  | 'PROXY'
  /** Nothing configured. Transcript-only; play controls stay hidden. */
  | 'DISABLED'

export interface VoiceEnv {
  apiKey?: string | undefined
  voiceId?: string | undefined
  proxyBaseUrl?: string | undefined
  ttsModelId?: string | undefined
  sttModelId?: string | undefined
}

export interface VoiceConfig {
  mode: VoiceMode
  /** Null in `PROXY` and `DISABLED` modes — the device never sees a key there. */
  apiKey: string | null
  /** Origin to call. ElevenLabs in `DIRECT` mode, our backend in `PROXY`. */
  baseUrl: string
  voiceId: string
  ttsModelId: string
  sttModelId: string
}

export const ELEVENLABS_API = 'https://api.elevenlabs.io'

/**
 * Rachel. ElevenLabs' default library voice, so the demo speaks without anyone
 * having to create a voice first. Override with EXPO_PUBLIC_ELEVENLABS_VOICE_ID.
 */
export const DEFAULT_VOICE_ID = '21m00Tcm4TlvDq8ikWAM'

/**
 * Flash is the low-latency model. The coach speaks in response to a tap, so
 * time-to-first-audio matters more than the last increment of naturalness.
 */
export const DEFAULT_TTS_MODEL = 'eleven_flash_v2_5'

/** Scribe v2 is the current speech-to-text model. */
export const DEFAULT_STT_MODEL = 'scribe_v2'

const trimmed = (value: string | undefined): string | null => {
  const next = value?.trim()
  return next ? next : null
}

/** Strip a trailing slash so callers can always join with a leading one. */
const origin = (value: string): string => value.replace(/\/+$/, '')

/**
 * Pure so the precedence rules are testable without touching `process.env`.
 */
export function resolveVoiceConfig(env: VoiceEnv): VoiceConfig {
  const proxyBaseUrl = trimmed(env.proxyBaseUrl)
  const apiKey = trimmed(env.apiKey)

  const shared = {
    voiceId: trimmed(env.voiceId) ?? DEFAULT_VOICE_ID,
    ttsModelId: trimmed(env.ttsModelId) ?? DEFAULT_TTS_MODEL,
    sttModelId: trimmed(env.sttModelId) ?? DEFAULT_STT_MODEL,
  }

  // Proxy first: if the backend can hold the key, the device should not.
  if (proxyBaseUrl) {
    return { mode: 'PROXY', apiKey: null, baseUrl: origin(proxyBaseUrl), ...shared }
  }

  if (apiKey) {
    return { mode: 'DIRECT', apiKey, baseUrl: ELEVENLABS_API, ...shared }
  }

  return { mode: 'DISABLED', apiKey: null, baseUrl: ELEVENLABS_API, ...shared }
}

/**
 * Whether the live voice layer is switched on at all.
 *
 * Recording and the ElevenLabs calls need a dev build: Expo Go cannot give
 * expo-audio a working microphone, so a key alone is not enough to make the
 * live path work there — it just makes it fail later and less clearly. Live
 * voice is therefore opt-in, and the default everywhere is the demo path,
 * which needs nothing and cannot break in front of an audience.
 *
 * Set EXPO_PUBLIC_VOICE_LIVE=1 in a dev build to turn the microphone on.
 */
export function voiceLiveEnabled(): boolean {
  return process.env.EXPO_PUBLIC_VOICE_LIVE === '1'
}

/**
 * Reads the environment Metro inlined at build time.
 *
 * Each `process.env.EXPO_PUBLIC_*` must be written out as a static member
 * expression — Metro substitutes these textually, so a computed lookup like
 * `process.env[name]` resolves to undefined in a release bundle.
 *
 * Called rather than evaluated at module scope so tests can set `process.env`
 * and re-resolve.
 */
export function voiceConfigFromEnv(): VoiceConfig {
  // A key that is present but not opted in resolves to DISABLED, which every
  // caller already handles: play controls stay hidden and the coach room uses
  // its stand-in. One gate, and nothing downstream has to know about it.
  if (!voiceLiveEnabled()) return resolveVoiceConfig({})

  return resolveVoiceConfig({
    apiKey: process.env.EXPO_PUBLIC_ELEVENLABS_API_KEY,
    voiceId: process.env.EXPO_PUBLIC_ELEVENLABS_VOICE_ID,
    proxyBaseUrl: process.env.EXPO_PUBLIC_VOICE_PROXY_URL,
    ttsModelId: process.env.EXPO_PUBLIC_ELEVENLABS_TTS_MODEL,
    sttModelId: process.env.EXPO_PUBLIC_ELEVENLABS_STT_MODEL,
  })
}
