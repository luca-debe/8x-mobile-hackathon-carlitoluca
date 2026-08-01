import {
  DEFAULT_STT_MODEL,
  DEFAULT_TTS_MODEL,
  DEFAULT_VOICE_ID,
  ELEVENLABS_API,
  resolveVoiceConfig,
  voiceConfigFromEnv,
} from './config'

describe('resolveVoiceConfig', () => {
  it('goes direct to ElevenLabs when only a key is set', () => {
    const config = resolveVoiceConfig({ apiKey: 'sk_test' })
    expect(config.mode).toBe('DIRECT')
    expect(config.apiKey).toBe('sk_test')
    expect(config.baseUrl).toBe(ELEVENLABS_API)
  })

  it('prefers the proxy over a key, so the safer transport wins by configuration', () => {
    const config = resolveVoiceConfig({
      apiKey: 'sk_test',
      proxyBaseUrl: 'https://api.cadence.test',
    })
    expect(config.mode).toBe('PROXY')
    expect(config.baseUrl).toBe('https://api.cadence.test')
  })

  it('never hands the device a key in proxy mode', () => {
    const config = resolveVoiceConfig({
      apiKey: 'sk_test',
      proxyBaseUrl: 'https://api.cadence.test',
    })
    expect(config.apiKey).toBeNull()
  })

  it('strips a trailing slash so callers can always join with a leading one', () => {
    const config = resolveVoiceConfig({ proxyBaseUrl: 'https://api.cadence.test/' })
    expect(config.baseUrl).toBe('https://api.cadence.test')
  })

  it('disables rather than throwing when nothing is configured', () => {
    expect(resolveVoiceConfig({}).mode).toBe('DISABLED')
  })

  it('treats whitespace-only env values as absent', () => {
    expect(resolveVoiceConfig({ apiKey: '   ', proxyBaseUrl: '' }).mode).toBe('DISABLED')
  })

  it('falls back to a library voice and the low-latency models', () => {
    const config = resolveVoiceConfig({ apiKey: 'sk_test' })
    expect(config.voiceId).toBe(DEFAULT_VOICE_ID)
    expect(config.ttsModelId).toBe(DEFAULT_TTS_MODEL)
    expect(config.sttModelId).toBe(DEFAULT_STT_MODEL)
  })

  it('lets the environment override the voice and both models', () => {
    const config = resolveVoiceConfig({
      apiKey: 'sk_test',
      voiceId: 'voice_custom',
      ttsModelId: 'eleven_multilingual_v2',
      sttModelId: 'scribe_v1',
    })
    expect(config.voiceId).toBe('voice_custom')
    expect(config.ttsModelId).toBe('eleven_multilingual_v2')
    expect(config.sttModelId).toBe('scribe_v1')
  })
})

/**
 * Guards the variable NAMES, which nothing else can. A typo in one of these
 * would make the app silently voiceless with a perfectly good key in `.env.local`
 * — and it would typecheck, because `process.env` reads are all `string | undefined`.
 */
describe('voiceConfigFromEnv', () => {
  const KEYS = [
    'EXPO_PUBLIC_ELEVENLABS_API_KEY',
    'EXPO_PUBLIC_ELEVENLABS_VOICE_ID',
    'EXPO_PUBLIC_VOICE_PROXY_URL',
    'EXPO_PUBLIC_ELEVENLABS_TTS_MODEL',
    'EXPO_PUBLIC_ELEVENLABS_STT_MODEL',
    'EXPO_PUBLIC_VOICE_LIVE',
  ] as const

  const original: Record<string, string | undefined> = {}

  beforeEach(() => {
    for (const key of KEYS) {
      original[key] = process.env[key]
      delete process.env[key]
    }
  })

  /** Turns the opt-in on for the tests that are about transport, not gating. */
  const optIn = () => {
    process.env.EXPO_PUBLIC_VOICE_LIVE = '1'
  }

  afterEach(() => {
    for (const key of KEYS) {
      if (original[key] === undefined) delete process.env[key]
      else process.env[key] = original[key]
    }
  })

  it('is DISABLED with a clean environment, so tests never reach the network', () => {
    expect(voiceConfigFromEnv().mode).toBe('DISABLED')
  })

  it('stays DISABLED when a key is set but live voice was never opted into', () => {
    // Expo Go has a key and no usable microphone. Reading the key there would
    // arm a path that can only fail, so the opt-in gates it.
    process.env.EXPO_PUBLIC_ELEVENLABS_API_KEY = 'sk_from_env'
    expect(voiceConfigFromEnv().mode).toBe('DISABLED')
  })

  it('stays DISABLED when a proxy is set but live voice was never opted into', () => {
    process.env.EXPO_PUBLIC_VOICE_PROXY_URL = 'https://api.cadence.test'
    expect(voiceConfigFromEnv().mode).toBe('DISABLED')
  })

  it('reads the key from EXPO_PUBLIC_ELEVENLABS_API_KEY', () => {
    optIn()
    process.env.EXPO_PUBLIC_ELEVENLABS_API_KEY = 'sk_from_env'
    const config = voiceConfigFromEnv()
    expect(config.mode).toBe('DIRECT')
    expect(config.apiKey).toBe('sk_from_env')
  })

  it('reads the proxy from EXPO_PUBLIC_VOICE_PROXY_URL and drops the key', () => {
    optIn()
    process.env.EXPO_PUBLIC_ELEVENLABS_API_KEY = 'sk_from_env'
    process.env.EXPO_PUBLIC_VOICE_PROXY_URL = 'https://api.cadence.test'
    const config = voiceConfigFromEnv()
    expect(config.mode).toBe('PROXY')
    expect(config.apiKey).toBeNull()
  })

  it('reads the voice and both model overrides', () => {
    optIn()
    process.env.EXPO_PUBLIC_ELEVENLABS_API_KEY = 'sk_from_env'
    process.env.EXPO_PUBLIC_ELEVENLABS_VOICE_ID = 'voice_env'
    process.env.EXPO_PUBLIC_ELEVENLABS_TTS_MODEL = 'tts_env'
    process.env.EXPO_PUBLIC_ELEVENLABS_STT_MODEL = 'stt_env'
    const config = voiceConfigFromEnv()
    expect(config.voiceId).toBe('voice_env')
    expect(config.ttsModelId).toBe('tts_env')
    expect(config.sttModelId).toBe('stt_env')
  })
})
