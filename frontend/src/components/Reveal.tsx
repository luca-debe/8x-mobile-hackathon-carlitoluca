import React, { useEffect } from 'react'
import type { ViewStyle } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
} from 'react-native-reanimated'
import { spring, duration } from '@/design/motion'

interface Props {
  /** Position in the stagger. 0 enters first. */
  index?: number
  style?: ViewStyle
  children: React.ReactNode
}

/**
 * The screen's entrance: each block rises a little and fades in, one after the
 * next.
 *
 * One orchestrated arrival beats a dozen scattered micro-animations — the eye
 * gets led down the screen in the order the content matters, and it costs a
 * single spring per block. `spring.entrance` is overdamped, so nothing
 * overshoots; opening the app twenty times a day should feel calm.
 *
 * Snaps straight to the resting state under reduced motion. Story 76.
 */
export function Reveal({ index = 0, style, children }: Props) {
  const progress = useSharedValue(0)
  const reducedMotion = useReducedMotion()

  useEffect(() => {
    progress.value = reducedMotion
      ? 1
      : withDelay(index * duration.revealStagger, withSpring(1, spring.entrance))
  }, [index, progress, reducedMotion])

  const animated = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * duration.revealTravel }],
  }))

  return <Animated.View style={[style, animated]}>{children}</Animated.View>
}
