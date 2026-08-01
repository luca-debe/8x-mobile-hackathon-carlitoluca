import React, { useEffect } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import { LinearGradient } from 'expo-linear-gradient'
import type { Digest } from '@/domain/contract'
import { haptic } from '@/design/haptics'
import { duration, spring } from '@/design/motion'
import { absoluteFill, alpha, color, layout, radius, space } from '@/design/tokens'
import { type } from '@/design/typography'
import { Icon, type IconName } from './Icon'

const ICON: Record<Digest['type'], IconName> = {
  DAILY_BRIEF: 'sun',
  WEEKLY_REVIEW: 'doc',
  RACE_COUNTDOWN: 'timer',
  CONFLICT_ALERT: 'alert',
}

interface Props {
  digests: Digest[]
  onOpen: (digest: Digest) => void
}

function Bubble({ digest, onOpen }: { digest: Digest; onOpen: (d: Digest) => void }) {
  const spin = useSharedValue(0)
  const scale = useSharedValue(1)
  const reducedMotion = useReducedMotion()

  useEffect(() => {
    if (digest.read || reducedMotion) return
    // The one permitted linear loop: ambient, not responsive to input.
    spin.value = withRepeat(
      withTiming(1, { duration: duration.bubbleRing, easing: Easing.linear }),
      -1,
    )
  }, [digest.read, reducedMotion, spin])

  const ringStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${spin.value * 360}deg` }],
  }))
  const pressStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }))

  const tint = digest.read ? color.text.tertiary : digest.accentGradient[0]

  return (
    <Pressable
      onPressIn={() => {
        scale.value = withSpring(0.94, spring.snappy)
      }}
      onPressOut={() => {
        scale.value = withSpring(1, spring.snappy)
      }}
      onPress={() => {
        haptic.select()
        onOpen(digest)
      }}
      accessibilityRole="button"
      accessibilityLabel={`${digest.label} digest${digest.read ? '' : ', unread'}. ${digest.headline}`}
    >
      <Animated.View style={[styles.bubbleWrap, pressStyle]}>
        <View style={styles.ringSlot}>
          {digest.read ? (
            <View style={styles.readRing} />
          ) : (
            <Animated.View style={[styles.unreadRing, ringStyle]}>
              <LinearGradient
                colors={digest.accentGradient}
                start={{ x: 0.1, y: 0 }}
                end={{ x: 0.9, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
            </Animated.View>
          )}
          <View style={styles.face}>
            <Icon name={ICON[digest.type]} size={20} tint={tint} weight={1.6} />
          </View>
        </View>
        <Text
          style={[styles.label, !digest.read && styles.labelUnread]}
          numberOfLines={1}
        >
          {digest.label}
        </Text>
      </Animated.View>
    </Pressable>
  )
}

/**
 * Catch-up briefs without leaving the home screen. Stories 11, 12.
 *
 * Unread carries a slowly rotating gradient ring; read gets a static hairline.
 * The ring colour comes from the digest's own accent pair, so the row reads as
 * four distinct briefs rather than four instances of one control.
 */
export function DigestBubbles({ digests, onOpen }: Props) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.scroll}
    >
      {digests.map((d) => (
        <Bubble key={d.id} digest={d} onOpen={onOpen} />
      ))}
    </ScrollView>
  )
}

const RING = layout.bubbleSize
const FACE = RING - 4

const styles = StyleSheet.create({
  scroll: {
    paddingHorizontal: space.gutter,
    gap: space.lg,
    paddingVertical: space.xs,
  },
  bubbleWrap: {
    alignItems: 'center',
    gap: 7,
    width: RING + 8,
  },
  ringSlot: {
    width: RING,
    height: RING,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadRing: {
    ...absoluteFill,
    borderRadius: radius.pill,
    overflow: 'hidden',
    /* Full-chroma rings were the highest-saturation thing above the fold and
       pulled the eye ahead of the greeting. Same identity, one step back. */
    opacity: 0.88,
  },
  readRing: {
    ...absoluteFill,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.border.hairline,
  },
  face: {
    width: FACE,
    height: FACE,
    borderRadius: radius.pill,
    backgroundColor: color.bg.surface,
    borderWidth: 2.5,
    borderColor: color.bg.base,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    ...type.micro,
    color: color.text.tertiary,
    textTransform: 'uppercase',
  },
  labelUnread: { color: alpha(color.text.primary, 0.82) },
})
