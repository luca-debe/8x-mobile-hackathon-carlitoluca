import React from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { haptic } from '@/design/haptics'
import { color, radius, space } from '@/design/tokens'
import { type } from '@/design/typography'
import { useCoachSpeech, type CoachSpeech } from '@/voice/useCoachSpeech'

interface Props {
  /** The script. Always rendered, whether or not it can be spoken. */
  script: string
  /** Pre-rendered audio, when the backend sent any. */
  audioUrl?: string | null
  /** Names the cache file. Pass a conflict or digest id. */
  cacheKey: string
  /** The athlete's `Preferences.voiceEnabled`. */
  enabled?: boolean
  label?: string
  /** Injected in tests, and by any caller that wants to share one client. */
  speech?: CoachSpeech
}

/**
 * A spoken brief, and the text of it. SPEC.md stories 57 and 58.
 *
 * The text is unconditional and the audio is not: story 58 makes voice an
 * accessibility affordance rather than a channel of its own, so the script
 * renders whether synthesis is configured, broken, or absent. The play control
 * is the only part that comes and goes.
 *
 * Nothing plays on mount. Story 57 — opt-in per interaction — holds because
 * `useCoachSpeech` has no autoplay path and this component only calls `speak`
 * from a press.
 */
export function VoiceBrief({
  script,
  audioUrl = null,
  cacheKey,
  enabled = true,
  label = 'BRIEF',
  speech,
}: Props) {
  // The hook must run unconditionally; `speech` overrides its result rather than
  // replacing the call, so injecting one in a test does not change hook order.
  const own = useCoachSpeech({ script, audioUrl, cacheKey, enabled })
  const voice = speech ?? own

  if (!script.trim()) return null

  return (
    <View style={styles.block}>
      <Text style={styles.eyebrow}>{label}</Text>
      <Text style={styles.script}>{script}</Text>

      {voice.canSpeak ? (
        <Pressable
          style={styles.playButton}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabelFor(voice.state)}
          accessibilityState={{ busy: voice.state === 'SYNTHESIZING' }}
          disabled={voice.state === 'SYNTHESIZING'}
          onPress={() => {
            haptic.select()
            void voice.speak()
          }}
        >
          <Text style={styles.playLabel}>{labelFor(voice.state)}</Text>
        </Pressable>
      ) : null}

      {/* Named plainly rather than dressed as a retry. The transcript above is
          the working path, so this is information, not an error state. */}
      {voice.state === 'UNAVAILABLE' ? (
        <Text style={styles.unavailable}>Audio unavailable. The brief is above.</Text>
      ) : null}
    </View>
  )
}

function labelFor(state: CoachSpeech['state']): string {
  switch (state) {
    case 'SYNTHESIZING':
      return '· · ·'
    case 'PLAYING':
      return '❙❙ Stop'
    default:
      return '▶ Play'
  }
}

function accessibilityLabelFor(state: CoachSpeech['state']): string {
  switch (state) {
    case 'SYNTHESIZING':
      return 'Preparing audio'
    case 'PLAYING':
      return 'Stop the spoken brief'
    default:
      return 'Play the spoken brief'
  }
}

const styles = StyleSheet.create({
  block: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.border.hairline,
    paddingTop: space.md,
    gap: space.sm,
  },
  eyebrow: {
    ...type.caption,
    textTransform: 'uppercase',
  },
  script: {
    ...type.subhead,
    color: color.text.secondary,
  },
  playButton: {
    alignSelf: 'flex-start',
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.border.strong,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
  },
  playLabel: {
    ...type.subhead,
    color: color.text.primary,
  },
  unavailable: {
    ...type.micro,
    color: color.text.tertiary,
  },
})
