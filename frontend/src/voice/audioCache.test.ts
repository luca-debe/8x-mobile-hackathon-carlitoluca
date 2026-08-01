import { extensionFor } from './audioCache'

describe('extensionFor', () => {
  it('maps the mp3 we ask ElevenLabs for', () => {
    expect(extensionFor('audio/mpeg')).toBe('mp3')
  })

  it('ignores Content-Type parameters', () => {
    expect(extensionFor('audio/mpeg; charset=utf-8')).toBe('mp3')
  })

  it('is case-insensitive, because header casing is not ours to control', () => {
    expect(extensionFor('Audio/MPEG')).toBe('mp3')
  })

  it('maps the other formats a proxy might hand back', () => {
    expect(extensionFor('audio/wav')).toBe('wav')
    expect(extensionFor('audio/mp4')).toBe('m4a')
    expect(extensionFor('audio/webm')).toBe('webm')
  })

  it('falls back to mp3 on an unknown type rather than writing an extensionless file', () => {
    expect(extensionFor('application/octet-stream')).toBe('mp3')
    expect(extensionFor('')).toBe('mp3')
  })
})
