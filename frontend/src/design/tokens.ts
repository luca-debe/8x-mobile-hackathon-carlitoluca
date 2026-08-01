/**
 * Design tokens. SPEC.md § Design system.
 *
 * Nothing in feature code hardcodes a colour, radius, or spacing value.
 * If you need a value that is not here, add it here first.
 *
 * Aesthetic: "ink and volt". A near-black warm-neutral ink, one high-visibility
 * chartreuse accent reserved for *now* and *you*, and everything else in
 * greyscale. The accent is the scarcest thing on screen on purpose — when it
 * appears it means something.
 */

export const color = {
  bg: {
    /** Behind everything. The status bar and the void under the scroll. */
    void: '#050607',
    base: '#0A0B0D',
    surface: '#111316',
    elevated: '#181B20',
    /** Chips and inset wells sitting on an elevated surface. */
    raised: '#22262C',
  },
  border: {
    faint: 'rgba(255,255,255,0.05)',
    hairline: 'rgba(255,255,255,0.09)',
    strong: 'rgba(255,255,255,0.16)',
  },
  text: {
    primary: '#F4F5F2',
    secondary: '#989C97',
    tertiary: '#7A8085',
    /** On volt and on white fills. */
    inverse: '#0A0B0D',
  },
  accent: {
    /** The signature. Goal ring, "now", the one primary action. */
    goal: '#D6F84C',
    /** Volt held back — pressed states, filled tracks, dimmer marks. */
    deep: '#9CBC2E',
  },
  discipline: {
    RUN: '#6C9DFF',
    STRENGTH: '#F7A93B',
    HYROX_SIM: '#B08CFF',
    MOBILITY: '#4DE0A8',
    REST: '#5C6470',
  },
  /** Work is deliberately muted. The user cannot move it, so it must not compete. */
  source: {
    WORK: '#6B7280',
    PERSONAL: '#3ED2E0',
  },
  state: {
    onTrack: '#3FD68C',
    compromise: '#F2B34B',
    atRisk: '#FF6A5B',
    neutral: '#989C97',
  },
} as const

/** 4pt grid. */
export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  section: 32,
  /** Screen horizontal gutter. */
  gutter: 22,
} as const

export const radius = {
  sheet: 30,
  /** The hero card. Generous, because it is the one thing on the screen. */
  hero: 26,
  card: 20,
  inner: 14,
  chip: 10,
  /** Session and commitment blocks in the week grid. */
  block: 6,
  tag: 4,
  pill: 999,
} as const

/**
 * Translucent tint of a palette colour. Used for state-coloured backgrounds
 * and borders so those stay derived from the palette rather than being
 * re-typed as literal rgba strings in feature code.
 */
export function alpha(hex: string, opacity: number): string {
  const value = hex.replace('#', '')
  const r = parseInt(value.slice(0, 2), 16)
  const g = parseInt(value.slice(2, 4), 16)
  const b = parseInt(value.slice(4, 6), 16)
  return `rgba(${r},${g},${b},${opacity})`
}

/**
 * Two-stop gradients. Tuples, because expo-linear-gradient wants exactly two.
 *
 * These are all near-black on near-black. Depth here comes from a barely-there
 * shift in surface lightness, never from a colour wash.
 */
export const gradient = {
  /** Rest-day card. Deep, calm, deliberately not celebratory. */
  rest: ['#171B21', '#0E1013'] as const,
  /** Any elevated card that wants a lit top edge. */
  card: ['#1A1E23', '#12151A'] as const,
  /** The 1px specular line along the top of an elevated card. */
  edge: ['rgba(255,255,255,0.14)', 'rgba(255,255,255,0)'] as const,
  /** Scrim under the floating action, so the pill never sits on raw content. */
  fade: ['rgba(10,11,13,0)', 'rgba(10,11,13,0.96)'] as const,
} as const

export const scrim = 'rgba(0,0,0,0.68)'

export const layout = {
  headerExpanded: 62,
  headerCollapsed: 48,
  bubbleSize: 56,
  /** Minimum tap target — story 77. */
  minTapTarget: 44,
  /** Height of one hour in the week grid. */
  hourHeight: 56,
  /** Drag snaps to this many minutes. */
  snapMinutes: 15,
  /** Metric card width. Sized so a second card peeks in — a scroll cue. */
  metricCard: 166,
  /** Hairline. Reads as a real 1px line on every density. */
  hairline: 1,
} as const

/**
 * The single permitted shadow, per SPEC.md § Depth: only genuinely lifted
 * things get one. The hero card and the floating action are lifted; nothing
 * else is.
 */
export const shadow = {
  lifted: {
    shadowColor: '#000000',
    shadowOpacity: 0.5,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 12,
  },
} as const

/**
 * RN 0.86 dropped `StyleSheet.absoluteFillObject` from its public types, and
 * `absoluteFill` is a registered style id that cannot be spread. This is the
 * plain object equivalent.
 */
export const absoluteFill = {
  position: 'absolute',
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
} as const

export type DisciplineKey = keyof typeof color.discipline
export type SourceKey = keyof typeof color.source
export type StateKey = keyof typeof color.state
