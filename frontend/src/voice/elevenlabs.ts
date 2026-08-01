import {
  ELEVENLABS_API,
  voiceConfigFromEnv,
  type VoiceConfig,
} from './config'

/**
 * The ElevenLabs client. SPEC.md § Modules (`voice/`).
 *
 * Two calls in opposite directions:
 *   - `transcribe` turns what the athlete said into the `feedback` string the
 *     backend's Claude tool loop consumes.
 *   - `synthesize` turns the `message` that loop returns back into audio.
 *
 * The LLM and its tool calls stay behind the backend seam. This module only
 * moves audio across the microphone and the speaker.
 *
 * NOTE: SPEC.md § Modules currently says `voice/` "never calls ElevenLabs
 * directly". That was written when synthesis was going to happen backend-side
 * and `VoicePayload.audioUrl` would arrive pre-rendered. It no longer holds:
 * transcription has to happen on the device (the audio is here), and once the
 * key is on the device anyway, synthesising here too avoids a round trip through
 * the backend for bytes it would only pass through. `PROXY` mode in `config.ts`
 * is the path back to the spec's original arrangement.
 *
 * Nothing here throws. Every failure is a value with a reason, matching
 * `resolve/client.ts` — voice is additive, so a dead key must degrade the
 * feature and never break the interaction that invoked it.
 *
 * `fetch` and `FormData` are injected rather than intercepted, for the same
 * reason `resolve/client.ts` injects fetch: it tests the same observable
 * behaviour without a second HTTP mocking stack under React Native's jest.
 */

export type VoiceFailure =
  /** No key and no proxy. Expected, not an error. */
  | 'NOT_CONFIGURED'
  /** Nothing to say, or nothing recorded. */
  | 'EMPTY_INPUT'
  | 'NETWORK_ERROR'
  | 'BAD_STATUS'
  | 'BAD_PAYLOAD'

export interface VoiceUnavailable {
  status: 'UNAVAILABLE'
  reason: VoiceFailure
  /** Operator-facing. Surfaced in logs, never in the UI. */
  detail: string | null
}

export interface Synthesis {
  status: 'OK'
  bytes: Uint8Array
  /** Drives the cache file's extension, which is how the player picks a decoder. */
  mimeType: string
}

export interface Transcription {
  status: 'OK'
  /** Trimmed. This is what goes over the seam as `CoachRequest.feedback`. */
  text: string
  languageCode: string | null
  /** 0..1 as reported by ElevenLabs. Null when it did not say. */
  languageProbability: number | null
}

export type SynthesisResult = Synthesis | VoiceUnavailable
export type TranscriptionResult = Transcription | VoiceUnavailable

/** A recording on disk, as `expo-audio`'s recorder leaves it. */
export interface AudioUpload {
  /** `file://` URI from `AudioRecorder.uri`. */
  uri: string
  /** Filename including extension; ElevenLabs sniffs the format from it. */
  name: string
  mimeType: string
}

export interface VoiceClientConfig extends Partial<VoiceConfig> {
  fetchImpl?: typeof fetch
  /**
   * Injected because React Native's `FormData` accepts `{uri, name, type}` file
   * parts that no spec-compliant implementation does, and because asserting on
   * appended parts is otherwise impossible in this jest environment.
   */
  formDataImpl?: () => FormData
  timeoutMs?: number
}

/**
 * mp3 at 128kbps. Universally decodable by the platform players, and small
 * enough that a paragraph of coach speech arrives in one round trip.
 */
const OUTPUT_FORMAT = 'mp3_44100_128'

/**
 * `blob:` and `data:` URLs are in-memory handles a browser recorder produces;
 * `file://` is a real path only the native runtime can stream.
 */
export const isObjectUrl = (uri: string): boolean =>
  uri.startsWith('blob:') || uri.startsWith('data:')

const unavailable = (
  reason: VoiceFailure,
  detail: string | null = null,
): VoiceUnavailable => ({ status: 'UNAVAILABLE', reason, detail })

export function createVoiceClient(overrides: VoiceClientConfig = {}) {
  const {
    fetchImpl,
    formDataImpl,
    timeoutMs = 20_000,
    ...configOverrides
  } = overrides

  const config: VoiceConfig = { ...voiceConfigFromEnv(), ...configOverrides }
  const doFetch = fetchImpl ?? globalThis.fetch
  const newFormData = formDataImpl ?? (() => new FormData())

  /**
   * ElevenLabs authenticates with `xi-api-key`. In `PROXY` mode the device has
   * no key to send and the backend supplies its own, so the header is absent.
   */
  const authHeaders = (): Record<string, string> =>
    config.apiKey ? { 'xi-api-key': config.apiKey } : {}

  /**
   * `AbortSignal.timeout` rather than a manual controller — same as the
   * resolver. Synthesis of a paragraph is slower than a JSON round trip, hence
   * the longer default.
   */
  const signal = () => AbortSignal.timeout(timeoutMs)

  async function synthesize(text: string): Promise<SynthesisResult> {
    if (config.mode === 'DISABLED') return unavailable('NOT_CONFIGURED')

    const script = text.trim()
    if (!script) return unavailable('EMPTY_INPUT')

    const url =
      config.mode === 'PROXY'
        ? `${config.baseUrl}/voice/tts`
        : `${config.baseUrl}/v1/text-to-speech/${config.voiceId}?output_format=${OUTPUT_FORMAT}`

    let res: Response
    try {
      res = await doFetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        // The proxy gets the voice and model too, so switching transports never
        // silently changes which voice the coach speaks in.
        body: JSON.stringify({
          text: script,
          model_id: config.ttsModelId,
          ...(config.mode === 'PROXY' ? { voice_id: config.voiceId } : {}),
        }),
        signal: signal(),
      })
    } catch (error) {
      return unavailable('NETWORK_ERROR', String(error))
    }

    if (!res.ok) return unavailable('BAD_STATUS', `HTTP ${res.status}`)

    try {
      const buffer = await res.arrayBuffer()
      // A 200 with no body is a configuration problem wearing a success code.
      if (buffer.byteLength === 0) return unavailable('BAD_PAYLOAD', 'empty body')
      return {
        status: 'OK',
        bytes: new Uint8Array(buffer),
        mimeType: res.headers.get('content-type') ?? 'audio/mpeg',
      }
    } catch (error) {
      return unavailable('BAD_PAYLOAD', String(error))
    }
  }

  async function transcribe(audio: AudioUpload): Promise<TranscriptionResult> {
    if (config.mode === 'DISABLED') return unavailable('NOT_CONFIGURED')
    if (!audio.uri) return unavailable('EMPTY_INPUT', 'recorder produced no file')

    const url =
      config.mode === 'PROXY'
        ? `${config.baseUrl}/voice/stt`
        : `${config.baseUrl}/v1/speech-to-text`

    const form = newFormData()

    // Two runtimes, two file parts. On a device the recorder leaves a `file://`
    // path and React Native's FormData streams it off disk from `{uri, name,
    // type}` — the documented idiom, hence the cast past the DOM's Blob type.
    // In a browser the recorder leaves a `blob:` object URL, and appending that
    // object would post the string "[object Object]"; there the blob has to be
    // read back and appended for real.
    if (isObjectUrl(audio.uri)) {
      let blob: Blob
      try {
        blob = await (await doFetch(audio.uri)).blob()
      } catch (error) {
        return unavailable('EMPTY_INPUT', `could not read recording: ${error}`)
      }
      if (blob.size === 0) return unavailable('EMPTY_INPUT', 'recording was empty')
      form.append('file', blob, audio.name)
    } else {
      form.append('file', {
        uri: audio.uri,
        name: audio.name,
        type: audio.mimeType,
      } as unknown as Blob)
    }

    form.append('model_id', config.sttModelId)

    let res: Response
    try {
      res = await doFetch(url, {
        method: 'POST',
        // Content-Type is deliberately unset: the runtime has to add the
        // multipart boundary, and setting it by hand corrupts the body.
        headers: authHeaders(),
        body: form,
        signal: signal(),
      })
    } catch (error) {
      return unavailable('NETWORK_ERROR', String(error))
    }

    if (!res.ok) return unavailable('BAD_STATUS', `HTTP ${res.status}`)

    let payload: unknown
    try {
      payload = await res.json()
    } catch (error) {
      return unavailable('BAD_PAYLOAD', String(error))
    }

    return readTranscription(payload)
  }

  return { config, synthesize, transcribe }
}

/**
 * Exported for its own test. ElevenLabs returns word-level timing and speaker
 * ids we have no use for; the coach seam wants one string, so everything else
 * is dropped here rather than carried through the app.
 *
 * A response whose `text` is only whitespace means the athlete tapped the mic
 * and said nothing. That is `EMPTY_INPUT`, not a failure to transcribe — the
 * caller should say "I didn't catch that", not "transcription unavailable".
 */
export function readTranscription(payload: unknown): TranscriptionResult {
  if (typeof payload !== 'object' || payload === null) {
    return unavailable('BAD_PAYLOAD', 'response was not an object')
  }

  const body = payload as Record<string, unknown>
  const text = typeof body.text === 'string' ? body.text.trim() : null
  if (text === null) return unavailable('BAD_PAYLOAD', 'no text field')
  if (!text) return unavailable('EMPTY_INPUT', 'transcript was blank')

  return {
    status: 'OK',
    text,
    languageCode:
      typeof body.language_code === 'string' ? body.language_code : null,
    languageProbability:
      typeof body.language_probability === 'number'
        ? body.language_probability
        : null,
  }
}

export { ELEVENLABS_API }
export type VoiceClient = ReturnType<typeof createVoiceClient>
