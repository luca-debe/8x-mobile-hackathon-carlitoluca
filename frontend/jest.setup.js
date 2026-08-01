/* eslint-env jest */

// Haptics are fire-and-forget side effects. We assert behaviour, not haptic
// invocation (see SPEC.md "What does not get tested"), so a silent stub is
// enough to keep them from touching native in tests.
jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(() => Promise.resolve()),
  impactAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: {
    Success: 'success',
    Warning: 'warning',
    Error: 'error',
  },
}))

jest.mock('expo-linear-gradient', () => {
  const { View } = require('react-native')
  return { LinearGradient: View }
})

// expo-audio builds its player class off a native prototype at import time, so
// merely importing it throws under jest. The voice layer is tested at its two
// seams instead — `voice/elevenlabs.test.ts` covers the ElevenLabs calls with an
// injected fetch, and component tests cover what the UI shows. Neither needs a
// real player, so this keeps the import cheap and silent.
//
// `AudioPlayer` here is deliberately inert: nothing in a test should depend on
// audio actually playing.
jest.mock('expo-audio', () => {
  const player = {
    id: 'test-player',
    playing: false,
    play: jest.fn(),
    pause: jest.fn(),
    replace: jest.fn(),
    seekTo: jest.fn(() => Promise.resolve()),
    remove: jest.fn(),
    addListener: jest.fn(() => ({ remove: jest.fn() })),
  }

  const recorder = {
    isRecording: false,
    uri: 'file:///cache/test-recording.m4a',
    prepareToRecordAsync: jest.fn(() => Promise.resolve()),
    record: jest.fn(),
    stop: jest.fn(() => Promise.resolve()),
  }

  return {
    createAudioPlayer: jest.fn(() => player),
    useAudioPlayer: jest.fn(() => player),
    useAudioRecorder: jest.fn(() => recorder),
    // Metering drives the orb. Tests assert the loop, not the level, so a
    // silent meter is the right default here — `normaliseMeter` is covered
    // directly in `voice/useVoiceInput.test.ts`.
    useAudioRecorderState: jest.fn(() => ({
      isRecording: false,
      durationMillis: 0,
      metering: undefined,
    })),
    setAudioModeAsync: jest.fn(() => Promise.resolve()),
    setIsAudioActiveAsync: jest.fn(() => Promise.resolve()),
    requestRecordingPermissionsAsync: jest.fn(() =>
      Promise.resolve({ granted: true, status: 'granted' }),
    ),
    getRecordingPermissionsAsync: jest.fn(() =>
      Promise.resolve({ granted: true, status: 'granted' }),
    ),
    RecordingPresets: {
      HIGH_QUALITY: { extension: '.m4a' },
      LOW_QUALITY: { extension: '.m4a' },
    },
  }
})
