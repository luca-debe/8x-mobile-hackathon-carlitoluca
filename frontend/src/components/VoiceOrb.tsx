import React, { useEffect, useId } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg'
import type { CoachTurnState } from '@/coach/useCoachTurn'
import { spring } from '@/design/motion'
import { absoluteFill, color, radius } from '@/design/tokens'

/**
 * The coach, as an object you can look at.
 *
 * A voice interface has no surface of its own, so it borrows one. The orb is
 * that surface: it says whether the app is listening, working, or waiting,
 * without a single word of chrome — which is what lets the screen around it
 * stay empty enough to talk into.
 *
 * Every state is a different *kind* of motion, not a different colour of the
 * same motion. Breathing means idle, rings leaving the orb mean it is hearing
 * you, a sweep means it is thinking. Someone glancing from across a table can
 * read it.
 *
 * Built from plain views plus one static SVG sphere: rings are animated
 * transforms rather than animated SVG props, so the whole thing runs on the UI
 * thread and never re-renders.
 */

interface Props {
  size: number
  state: CoachTurnState
  /**
   * Microphone level, 0..1. While LISTENING the body follows this instead of
   * the idle breath, which is what makes the orb read as hearing a person
   * rather than playing an animation at them.
   */
  level?: number
  /** Adds the ambient outer glow. Off for the small floating instance. */
  glow?: boolean
}

const RING_COUNT = 3
const RING_CYCLE = 2200

export function VoiceOrb({ size, state, level = 0, glow = true }: Props) {
  const reducedMotion = useReducedMotion()
  const listening = state === 'LISTENING'
  const working = state === 'TRANSCRIBING' || state === 'THINKING'
  const failed = state === 'FAILED'

  const tint = failed ? color.state.atRisk : color.accent.goal

  // One shared breath drives the sphere. Listening breathes deeper and faster,
  // because that is the state where the athlete needs to believe the mic is on.
  const breath = useSharedValue(0)
  useEffect(() => {
    cancelAnimation(breath)
    if (reducedMotion) {
      breath.value = 0
      return
    }
    const period = listening ? 900 : 3200
    breath.value = withRepeat(
      withSequence(
        withTiming(1, { duration: period / 2, easing: Easing.inOut(Easing.quad) }),
        withTiming(0, { duration: period / 2, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
    )
  }, [breath, listening, reducedMotion])

  // A press-independent settle when an answer lands: the orb steps forward once
  // and stays there, so "it replied" is felt before it is read.
  const settle = useSharedValue(1)
  useEffect(() => {
    if (reducedMotion) return
    if (state === 'ANSWERED' || state === 'FAILED') {
      settle.value = withSequence(
        withTiming(1.06, { duration: 160, easing: Easing.out(Easing.quad) }),
        withSpring(1, spring.standard),
      )
    }
  }, [reducedMotion, settle, state])

  /**
   * The meter arrives in steps every 80ms. Springing to each one turns a
   * staircase into a voice; reading it raw makes the orb stutter.
   */
  const voice = useSharedValue(0)
  useEffect(() => {
    voice.value = reducedMotion
      ? 0
      : withSpring(listening ? Math.max(0, Math.min(1, level)) : 0, spring.snappy)
  }, [level, listening, reducedMotion, voice])

  const sphereStyle = useAnimatedStyle(() => {
    // Listening hands the body over to the microphone; the idle breath keeps a
    // small share so a silent room still looks alive rather than frozen.
    const drive = listening ? voice.value * 0.16 + breath.value * 0.03 : breath.value * 0.03
    return { transform: [{ scale: settle.value * (1 + drive) }] }
  })

  const glowStyle = useAnimatedStyle(() => ({
    opacity:
      (listening ? 0.42 : 0.28) + breath.value * 0.16 + voice.value * 0.3,
    transform: [{ scale: 1 + breath.value * 0.05 + voice.value * 0.16 }],
  }))

  return (
    <View style={{ width: size, height: size }}>
      {glow ? (
        <Animated.View style={[styles.layer, glowStyle]}>
          <Sphere size={size} tint={tint} halo />
        </Animated.View>
      ) : null}

      {/* Rings leave the orb only while it is hearing you. */}
      {listening && !reducedMotion
        ? Array.from({ length: RING_COUNT }, (_, i) => (
            <Ring key={i} index={i} size={size} tint={tint} />
          ))
        : null}

      {working && !reducedMotion ? <Sweep size={size} tint={tint} /> : null}

      <Animated.View style={[styles.layer, sphereStyle]}>
        <Sphere size={size} tint={tint} bright={listening || state === 'ANSWERED'} />
      </Animated.View>
    </View>
  )
}

/**
 * A ripple heading outward. Three of them, evenly out of phase, so the orb
 * reads as continuously emitting rather than pulsing on a beat.
 */
function Ring({ index, size, tint }: { index: number; size: number; tint: string }) {
  const progress = useSharedValue(0)

  useEffect(() => {
    progress.value = withDelay(
      (index * RING_CYCLE) / RING_COUNT,
      withRepeat(withTiming(1, { duration: RING_CYCLE, easing: Easing.out(Easing.quad) }), -1),
    )
    return () => cancelAnimation(progress)
  }, [index, progress])

  const style = useAnimatedStyle(() => ({
    opacity: (1 - progress.value) * 0.5,
    transform: [{ scale: 0.62 + progress.value * 0.58 }],
  }))

  return (
    <Animated.View
      style={[
        styles.layer,
        style,
        {
          borderRadius: radius.pill,
          borderWidth: Math.max(1, size * 0.006),
          borderColor: tint,
        },
      ]}
    />
  )
}

/**
 * An indeterminate sweep for the two waiting states. The one place a linear
 * loop is right: it is a spinner, and a spinner that eases reads as stuttering.
 */
function Sweep({ size, tint }: { size: number; tint: string }) {
  const spin = useSharedValue(0)

  useEffect(() => {
    spin.value = withRepeat(withTiming(1, { duration: 1100, easing: Easing.linear }), -1)
    return () => cancelAnimation(spin)
  }, [spin])

  const style = useAnimatedStyle(() => ({
    transform: [{ rotate: `${spin.value * 360}deg` }],
  }))

  const stroke = Math.max(2, size * 0.014)
  const r = size / 2 - stroke
  const circumference = 2 * Math.PI * r

  return (
    <Animated.View style={[styles.layer, style]}>
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={tint}
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${circumference * 0.22} ${circumference}`}
        />
      </Svg>
    </Animated.View>
  )
}

/**
 * The body. A lit sphere rather than a flat disc: the light sits up and left,
 * the surface falls away to ink at the rim, and a soft catch sells curvature.
 *
 * Gradient ids come from `useId`, because two orbs can be mounted at once —
 * the launcher behind the coach room during the transition — and SVG resolves
 * `url(#id)` document-wide. Fixed ids let one orb repaint itself with the
 * other's gradient.
 */
function Sphere({
  size,
  tint,
  bright,
  halo,
}: {
  size: number
  tint: string
  bright?: boolean
  halo?: boolean
}) {
  const uid = useId().replace(/:/g, '')
  const body = `orb-${uid}`
  const spec = `spec-${uid}`

  return (
    <Svg width={size} height={size}>
      <Defs>
        {/* The glow is centred on the ball; only the body is lit off-axis. */}
        <RadialGradient
          id={body}
          cx={halo ? '50%' : '36%'}
          cy={halo ? '50%' : '27%'}
          r="78%"
        >
          {halo
            ? [
                <Stop key="a" offset="0.34" stopColor={tint} stopOpacity={0.17} />,
                <Stop key="b" offset="0.7" stopColor={tint} stopOpacity={0.05} />,
                <Stop key="c" offset="1" stopColor={tint} stopOpacity={0} />,
              ]
            : [
                <Stop
                  key="a"
                  offset="0"
                  stopColor="#FFFFFF"
                  stopOpacity={bright ? 0.95 : 0.8}
                />,
                <Stop key="b" offset="0.16" stopColor={tint} stopOpacity={1} />,
                <Stop key="c" offset="0.5" stopColor={tint} stopOpacity={bright ? 0.9 : 0.72} />,
                <Stop key="d" offset="0.82" stopColor={color.accent.deep} stopOpacity={0.4} />,
                <Stop key="e" offset="1" stopColor={color.bg.void} stopOpacity={0.92} />,
              ]}
        </RadialGradient>

        {/* A soft catch, not a grey dot: its own gradient so the edge dissolves. */}
        <RadialGradient id={spec} cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity={bright ? 0.75 : 0.5} />
          <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
        </RadialGradient>
      </Defs>

      <Circle
        cx={size / 2}
        cy={size / 2}
        r={halo ? size / 2 : size * 0.38}
        fill={`url(#${body})`}
      />

      {halo ? null : (
        <Circle cx={size * 0.37} cy={size * 0.29} r={size * 0.1} fill={`url(#${spec})`} />
      )}
    </Svg>
  )
}

const styles = StyleSheet.create({
  layer: { ...absoluteFill, alignItems: 'center', justifyContent: 'center' },
})
