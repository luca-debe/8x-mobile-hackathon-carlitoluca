import { createVoiceClient, readTranscription } from './elevenlabs'
import type { VoiceClientConfig } from './elevenlabs'

/**
 * A FormData stand-in that records what was appended.
 *
 * React Native's FormData takes `{uri, name, type}` file parts that no
 * spec-compliant implementation accepts, so the real one cannot be used to
 * assert the multipart body was built correctly.
 */
class RecordingFormData {
  parts: { name: string; value: unknown }[] = []
  append(name: string, value: unknown) {
    this.parts.push({ name, value })
  }
  get(name: string) {
    return this.parts.find((p) => p.name === name)?.value
  }
}

const audioResponse = (bytes = new Uint8Array([0xff, 0xfb, 0x90])) =>
  new Response(bytes, {
    status: 200,
    headers: { 'content-type': 'audio/mpeg' },
  })

const transcriptResponse = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })

/** Direct mode, fully specified, so no test depends on the ambient environment. */
const direct = (overrides: VoiceClientConfig = {}): VoiceClientConfig => ({
  mode: 'DIRECT',
  apiKey: 'sk_test',
  baseUrl: 'https://api.elevenlabs.test',
  voiceId: 'voice_rachel',
  ttsModelId: 'eleven_flash_v2_5',
  sttModelId: 'scribe_v2',
  formDataImpl: () => new RecordingFormData() as unknown as FormData,
  ...overrides,
})

const recording = {
  uri: 'file:///cache/feedback.m4a',
  name: 'feedback.m4a',
  mimeType: 'audio/m4a',
}

describe('synthesize', () => {
  it('posts the script to the configured voice and returns the bytes', async () => {
    const fetchImpl = jest.fn(async () => audioResponse())
    const client = createVoiceClient(direct({ fetchImpl: fetchImpl as never }))

    const result = await client.synthesize('Intervals move to Friday.')

    expect(result.status).toBe('OK')
    if (result.status !== 'OK') return
    expect(Array.from(result.bytes)).toEqual([0xff, 0xfb, 0x90])
    expect(result.mimeType).toBe('audio/mpeg')

    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toContain('/v1/text-to-speech/voice_rachel')
    expect(JSON.parse(init.body as string)).toEqual({
      text: 'Intervals move to Friday.',
      model_id: 'eleven_flash_v2_5',
    })
  })

  it('authenticates with xi-api-key in direct mode', async () => {
    const fetchImpl = jest.fn(async () => audioResponse())
    await createVoiceClient(direct({ fetchImpl: fetchImpl as never })).synthesize('hi')

    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    expect(init.headers).toMatchObject({ 'xi-api-key': 'sk_test' })
  })

  it('sends no key to our own proxy, and names the voice so it cannot drift', async () => {
    const fetchImpl = jest.fn(async () => audioResponse())
    const client = createVoiceClient(
      direct({
        mode: 'PROXY',
        apiKey: null,
        baseUrl: 'https://api.cadence.test',
        fetchImpl: fetchImpl as never,
      }),
    )

    await client.synthesize('hi')

    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api.cadence.test/voice/tts')
    expect(init.headers).not.toHaveProperty('xi-api-key')
    expect(JSON.parse(init.body as string)).toMatchObject({ voice_id: 'voice_rachel' })
  })

  it('reports NOT_CONFIGURED without a network call when voice is disabled', async () => {
    const fetchImpl = jest.fn(async () => audioResponse())
    const client = createVoiceClient(
      direct({ mode: 'DISABLED', apiKey: null, fetchImpl: fetchImpl as never }),
    )

    const result = await client.synthesize('hi')

    expect(result).toMatchObject({ status: 'UNAVAILABLE', reason: 'NOT_CONFIGURED' })
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('does not spend a call on an empty script', async () => {
    const fetchImpl = jest.fn(async () => audioResponse())
    const client = createVoiceClient(direct({ fetchImpl: fetchImpl as never }))

    expect(await client.synthesize('   ')).toMatchObject({ reason: 'EMPTY_INPUT' })
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('degrades instead of throwing when the network fails', async () => {
    const fetchImpl = jest.fn(async () => {
      throw new Error('offline')
    })
    const client = createVoiceClient(direct({ fetchImpl: fetchImpl as never }))

    expect(await client.synthesize('hi')).toMatchObject({ reason: 'NETWORK_ERROR' })
  })

  it('degrades on a rejected key', async () => {
    const fetchImpl = jest.fn(async () => new Response('nope', { status: 401 }))
    const client = createVoiceClient(direct({ fetchImpl: fetchImpl as never }))

    expect(await client.synthesize('hi')).toMatchObject({
      reason: 'BAD_STATUS',
      detail: 'HTTP 401',
    })
  })

  it('treats a 200 with an empty body as a bad payload, not as silence', async () => {
    const fetchImpl = jest.fn(
      async () => new Response(new Uint8Array([]), { status: 200 }),
    )
    const client = createVoiceClient(direct({ fetchImpl: fetchImpl as never }))

    expect(await client.synthesize('hi')).toMatchObject({ reason: 'BAD_PAYLOAD' })
  })
})

describe('transcribe', () => {
  it('uploads the recording as multipart with the STT model', async () => {
    const forms: RecordingFormData[] = []
    const fetchImpl = jest.fn(async () =>
      transcriptResponse({ text: 'my knee felt off', language_code: 'en' }),
    )
    const client = createVoiceClient(
      direct({
        fetchImpl: fetchImpl as never,
        formDataImpl: () => {
          const form = new RecordingFormData()
          forms.push(form)
          return form as unknown as FormData
        },
      }),
    )

    const result = await client.transcribe(recording)

    expect(result).toMatchObject({ status: 'OK', text: 'my knee felt off' })

    const [url] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api.elevenlabs.test/v1/speech-to-text')
    expect(forms[0]?.get('model_id')).toBe('scribe_v2')
    expect(forms[0]?.get('file')).toEqual({
      uri: recording.uri,
      name: 'feedback.m4a',
      type: 'audio/m4a',
    })
  })

  it('reads a browser recording back into a real blob before uploading it', async () => {
    // On web the recorder hands back a `blob:` object URL. Appending the
    // `{uri, name, type}` object there posts the string "[object Object]" and
    // ElevenLabs answers 400, so the blob has to be fetched and appended.
    const blob = new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/webm' })
    const forms: RecordingFormData[] = []
    const fetchImpl = jest.fn(async (input: unknown) =>
      typeof input === 'string' && input.startsWith('blob:')
        ? new Response(blob)
        : transcriptResponse({ text: 'heard in a browser' }),
    )

    const client = createVoiceClient(
      direct({
        fetchImpl: fetchImpl as never,
        formDataImpl: () => {
          const form = new RecordingFormData()
          forms.push(form)
          return form as unknown as FormData
        },
      }),
    )

    const result = await client.transcribe({
      uri: 'blob:http://localhost/9f6b',
      name: 'feedback.webm',
      mimeType: 'audio/webm',
    })

    expect(result).toMatchObject({ status: 'OK', text: 'heard in a browser' })
    expect(forms[0]?.get('file')).toBeInstanceOf(Blob)
  })

  it('reports an empty browser recording as nothing said, not a bad payload', async () => {
    const fetchImpl = jest.fn(async (input: unknown) =>
      typeof input === 'string' && input.startsWith('blob:')
        ? new Response(new Blob([]))
        : transcriptResponse({ text: 'unreachable' }),
    )
    const client = createVoiceClient(direct({ fetchImpl: fetchImpl as never }))

    const result = await client.transcribe({
      uri: 'blob:http://localhost/empty',
      name: 'feedback.webm',
      mimeType: 'audio/webm',
    })

    expect(result).toMatchObject({ status: 'UNAVAILABLE', reason: 'EMPTY_INPUT' })
  })

  it('leaves Content-Type unset so the runtime can add the multipart boundary', async () => {
    const fetchImpl = jest.fn(async () => transcriptResponse({ text: 'ok' }))
    await createVoiceClient(direct({ fetchImpl: fetchImpl as never })).transcribe(recording)

    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    expect(init.headers).not.toHaveProperty('Content-Type')
  })

  it('routes through our proxy without a key when one is configured', async () => {
    const fetchImpl = jest.fn(async () => transcriptResponse({ text: 'ok' }))
    const client = createVoiceClient(
      direct({
        mode: 'PROXY',
        apiKey: null,
        baseUrl: 'https://api.cadence.test',
        fetchImpl: fetchImpl as never,
      }),
    )

    await client.transcribe(recording)

    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://api.cadence.test/voice/stt')
    expect(init.headers).not.toHaveProperty('xi-api-key')
  })

  it('reports EMPTY_INPUT when the recorder produced no file', async () => {
    const fetchImpl = jest.fn(async () => transcriptResponse({ text: 'ok' }))
    const client = createVoiceClient(direct({ fetchImpl: fetchImpl as never }))

    expect(await client.transcribe({ ...recording, uri: '' })).toMatchObject({
      reason: 'EMPTY_INPUT',
    })
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('degrades instead of throwing when the network fails', async () => {
    const fetchImpl = jest.fn(async () => {
      throw new Error('offline')
    })
    const client = createVoiceClient(direct({ fetchImpl: fetchImpl as never }))

    expect(await client.transcribe(recording)).toMatchObject({ reason: 'NETWORK_ERROR' })
  })

  it('degrades when the body is not JSON', async () => {
    const fetchImpl = jest.fn(async () => new Response('<html>', { status: 200 }))
    const client = createVoiceClient(direct({ fetchImpl: fetchImpl as never }))

    expect(await client.transcribe(recording)).toMatchObject({ reason: 'BAD_PAYLOAD' })
  })
})

describe('readTranscription', () => {
  it('keeps the text, language, and confidence and drops the rest', () => {
    const result = readTranscription({
      language_code: 'en',
      language_probability: 0.98,
      text: 'Hello world!',
      words: [{ text: 'Hello', start: 0, end: 0.5, type: 'word' }],
    })

    expect(result).toEqual({
      status: 'OK',
      text: 'Hello world!',
      languageCode: 'en',
      languageProbability: 0.98,
    })
  })

  it('trims, because the seam sends this string straight to the planner', () => {
    const result = readTranscription({ text: '  knee felt off  ' })
    expect(result).toMatchObject({ text: 'knee felt off' })
  })

  it('reports a blank transcript as EMPTY_INPUT — the athlete said nothing', () => {
    expect(readTranscription({ text: '   ' })).toMatchObject({
      status: 'UNAVAILABLE',
      reason: 'EMPTY_INPUT',
    })
  })

  it('reports a missing text field as a bad payload', () => {
    expect(readTranscription({ language_code: 'en' })).toMatchObject({
      reason: 'BAD_PAYLOAD',
    })
  })

  it('reports a non-object payload as a bad payload', () => {
    expect(readTranscription('nope')).toMatchObject({ reason: 'BAD_PAYLOAD' })
    expect(readTranscription(null)).toMatchObject({ reason: 'BAD_PAYLOAD' })
  })

  it('leaves language null when ElevenLabs did not report one', () => {
    expect(readTranscription({ text: 'hi' })).toMatchObject({
      languageCode: null,
      languageProbability: null,
    })
  })
})
