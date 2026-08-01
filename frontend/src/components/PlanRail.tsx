import React, { useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
} from 'react-native-reanimated'
import { spring } from '@/design/motion'
import { alpha, color } from '@/design/tokens'

interface Props {
  /** 0..1 through the plan. */
  progress: number
}

/**
 * Progress through the plan, as a full-bleed hairline under the header.
 *
 * This replaces a 26pt ring next to the title. A ring that small can only say
 * "roughly a third"; a rail spanning the whole screen reads as a position on a
 * course, which is what the number actually means. It is also permanently in
 * view without taking a single point of content height — story 27 without the
 * tax.
 *
 * Fills from zero on mount, once, in step with the screen's entrance.
 */
export function PlanRail({ progress }: Props) {
  const clamped = Math.max(0, Math.min(1, progress))
  const fill = useSharedValue(0)
  const reducedMotion = useReducedMotion()

  useEffect(() => {
    fill.value = reducedMotion
      ? clamped
      : withDelay(120, withSpring(clamped, spring.entrance))
  }, [clamped, fill, reducedMotion])

  const fillStyle = useAnimatedStyle(() => ({
    width: `${fill.value * 100}%`,
  }))

  return (
    <View style={styles.track}>
      <Animated.View style={[styles.fill, fillStyle]}>
        {/* The head of the fill is where "now" is. Brighter than the rest of
            the bar so the eye lands on the position, not the length. */}
        <View style={styles.head} />
      </Animated.View>
    </View>
  )
}

const styles = StyleSheet.create({
  track: {
    height: 2,
    backgroundColor: alpha(color.text.primary, 0.07),
    overflow: 'hidden',
    pointerEvents: 'none',
  },
  fill: {
    height: 2,
    backgroundColor: color.accent.deep,
    justifyContent: 'center',
  },
  head: {
    position: 'absolute',
    right: 0,
    width: 26,
    height: 2,
    backgroundColor: color.accent.goal,
  },
})
