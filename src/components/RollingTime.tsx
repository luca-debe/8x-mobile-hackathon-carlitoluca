import React, { useEffect } from 'react'
import { StyleSheet, Text, TextStyle, View } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  Easing,
} from 'react-native-reanimated'
import { duration } from '@/design/motion'
import { formatGoalTime } from '@/format/time'

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'] as const

interface DigitProps {
  value: number
  style: TextStyle
  lineHeight: number
}

function RollingDigit({ value, style, lineHeight }: DigitProps) {
  const offset = useSharedValue(value)
  const reducedMotion = useReducedMotion()

  useEffect(() => {
    offset.value = reducedMotion
      ? value
      : withTiming(value, {
          duration: duration.rollingCounter,
          easing: Easing.out(Easing.cubic),
        })
  }, [value, offset, reducedMotion])

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -offset.value * lineHeight }],
  }))

  return (
    <View style={{ height: lineHeight, overflow: 'hidden' }}>
      <Animated.View style={animatedStyle}>
        {DIGITS.map((d) => (
          <Text key={d} style={[style, { height: lineHeight }]}>
            {d}
          </Text>
        ))}
      </Animated.View>
    </View>
  )
}

interface Props {
  seconds: number
  style: TextStyle
}

/**
 * The projected finish time, rolling digit by digit when it changes.
 *
 * SPEC.md § Signature interactions: "This is the emotional centre of the
 * product; the animation is what makes a number feel like a consequence."
 *
 * Honours the OS reduced-motion setting by snapping instead. Story 76.
 */
export function RollingTime({ seconds, style }: Props) {
  const text = formatGoalTime(seconds)
  const lineHeight = style.lineHeight ?? (style.fontSize ?? 16) * 1.2

  return (
    <View
      style={styles.row}
      accessibilityRole="text"
      accessibilityLabel={`Projected finish ${text}`}
    >
      {text.split('').map((char, i) =>
        char >= '0' && char <= '9' ? (
          <RollingDigit
            // Position is the identity here — the character at slot i is a
            // stable wheel that spins, not a new element each render.
            key={`d${i}`}
            value={Number(char)}
            style={style}
            lineHeight={lineHeight}
          />
        ) : (
          <Text key={`s${i}`} style={[style, { height: lineHeight }]}>
            {char}
          </Text>
        ),
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
})
