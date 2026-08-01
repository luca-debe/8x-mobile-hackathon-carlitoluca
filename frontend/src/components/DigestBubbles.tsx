import React, { useEffect } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'
import { LinearGradient } from 'expo-linear-gradient'
import type { Digest } from '@/domain/contract'
import { haptic } from '@/design/haptics'
import { duration } from '@/design/motion'
import { absoluteFill, color, layout, radius, space } from '@/design/tokens'
import { type } from '@/design/typography'

const ICON: Record<Digest['type'], string> = {
  DAILY_BRIEF: '☀',
  WEEKLY_REVIEW: '▤',
  RACE_COUNTDOWN: '◷',
  CONFLICT_ALERT: '⚠',
}

interface Props {
  digests: Digest[]
  onOpen: (digest: Digest) => void
}

function Bubble({ digest, onOpen }: { digest: Digest; onOpen: (d: Digest) => void }) {
  const spin = useSharedValue(0)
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

  return (
    <Pressable
      style={styles.bubbleWrap}
      onPress={() => {
        haptic.select()
        onOpen(digest)
      }}
      accessibilityRole="button"
      accessibilityLabel={`${digest.label} digest${digest.read ? '' : ', unread'}. ${digest.headline}`}
    >
      <View style={styles.ringSlot}>
        {digest.read ? (
          <View style={styles.readRing} />
        ) : (
          <Animated.View style={[styles.unreadRing, ringStyle]}>
            <LinearGradient
              colors={digest.accentGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
          </Animated.View>
        )}
        <View style={styles.face}>
          <Text style={styles.icon}>{ICON[digest.type]}</Text>
        </View>
      </View>
      <Text style={styles.label} numberOfLines={1}>
        {digest.label}
      </Text>
    </Pressable>
  )
}

/** Catch-up briefs without leaving the home screen. Stories 11, 12. */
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
const FACE = RING - 6

const styles = StyleSheet.create({
  scroll: {
    paddingHorizontal: space.gutter,
    gap: space.md,
    paddingVertical: space.sm,
  },
  bubbleWrap: {
    alignItems: 'center',
    gap: space.xs,
    width: RING,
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
  },
  readRing: {
    ...absoluteFill,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.border.strong,
  },
  face: {
    width: FACE,
    height: FACE,
    borderRadius: radius.pill,
    backgroundColor: color.bg.surface,
    borderWidth: 3,
    borderColor: color.bg.base,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    fontSize: 22,
    color: color.text.primary,
  },
  label: {
    ...type.caption,
    letterSpacing: 0,
    textTransform: 'none',
    color: color.text.secondary,
  },
})
