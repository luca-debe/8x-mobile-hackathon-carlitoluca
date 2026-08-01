import { Easing, WithSpringConfig, WithTimingConfig } from 'react-native-reanimated'

/**
 * Motion. SPEC.md § Design system.
 *
 * Spring only. Linear easing is banned outside opacity fades and the one
 * ambient bubble-ring rotation.
 */

export const spring = {
  /** Screen and sheet transitions. */
  standard: { damping: 18, stiffness: 220, mass: 1 } satisfies WithSpringConfig,
  /** Drag snap, press feedback. */
  snappy: { damping: 22, stiffness: 380, mass: 0.8 } satisfies WithSpringConfig,
  /** Bottom sheets. */
  sheet: { damping: 20, stiffness: 200, mass: 1 } satisfies WithSpringConfig,
  /**
   * The entrance. Overdamped on purpose — content settles into place without a
   * bounce, because a home screen that wobbles on every open gets tiring by
   * the third launch.
   */
  entrance: { damping: 26, stiffness: 180, mass: 1 } satisfies WithSpringConfig,
} as const

/** Opacity only. */
export const fade = {
  duration: 180,
  easing: Easing.out(Easing.quad),
} satisfies WithTimingConfig

export const duration = {
  /** Rolling projected-time counter. SPEC.md § Signature interactions. */
  rollingCounter: 600,
  /** Long-press threshold before a block becomes draggable. */
  dragActivation: 180,
  /** Stagger between conflict-sheet options. */
  optionStagger: 40,
  /** Ambient bubble ring rotation. The one permitted linear loop. */
  bubbleRing: 8000,
  /** Gap between blocks in the Today screen's entrance. */
  revealStagger: 55,
  /** Distance a block travels on entrance, in points. */
  revealTravel: 16,
  /** The "now" marker's breathe cycle. Ambient, like the bubble ring. */
  pulse: 2400,
} as const
