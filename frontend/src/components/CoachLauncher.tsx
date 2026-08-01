import React from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated'
import { haptic } from '@/design/haptics'
import { spring } from '@/design/motion'
import { alpha, color, radius, shadow, space } from '@/design/tokens'
import { type } from '@/design/typography'
import { VoiceOrb } from './VoiceOrb'

interface Props {
  onPress: () => void
  /** Distance from the bottom of the screen, above the tab bar. */
  bottom: number
}

/**
 * The way in to the coach.
 *
 * The conflict sheet handles what the app noticed. This handles what only the
 * athlete knows — a sore knee, an unlogged trip — so it floats above the day
 * rather than sitting in it. Deliberately not a tab: it is an interruption,
 * not a place.
 *
 * The same orb that fills the coach room, at a twelfth the area. Tapping it
 * grows that object into the screen, so the launcher reads as the thing you
 * are about to open rather than a button that leads somewhere unrelated.
 */
export function CoachLauncher({ onPress, bottom }: Props) {
  const scale = useSharedValue(1)
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }))

  return (
    <Animated.View style={[styles.wrap, { bottom }, style]}>
      <Pressable
        onPressIn={() => {
          scale.value = withSpring(0.92, spring.snappy)
        }}
        onPressOut={() => {
          scale.value = withSpring(1, spring.snappy)
        }}
        onPress={() => {
          haptic.select()
          onPress()
        }}
        accessibilityRole="button"
        accessibilityLabel="Talk to the coach"
        style={styles.button}
      >
        <View style={styles.face}>
          <VoiceOrb size={ORB} state="IDLE" glow={false} />
        </View>
        <Text style={styles.label}>ASK</Text>
      </Pressable>
    </Animated.View>
  )
}

const ORB = 46
const BUTTON = 60

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    right: space.gutter,
    alignItems: 'center',
    gap: 5,
  },
  button: { alignItems: 'center', gap: 5 },
  face: {
    width: BUTTON,
    height: BUTTON,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.bg.elevated,
    borderWidth: 1,
    borderColor: alpha(color.accent.goal, 0.28),
    ...shadow.lifted,
  },
  label: { ...type.micro, color: color.text.tertiary },
})
