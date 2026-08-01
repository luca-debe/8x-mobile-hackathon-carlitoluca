/**
 * Design tokens. SPEC.md § Design system.
 *
 * Nothing in feature code hardcodes a colour, radius, or spacing value.
 * If you need a value that is not here, add it here first.
 */

export const color = {
  bg: {
    base: '#0B0E14',
    surface: '#151A23',
    elevated: '#1D2430',
  },
  border: {
    hairline: 'rgba(255,255,255,0.08)',
    strong: 'rgba(255,255,255,0.16)',
  },
  text: {
    primary: '#F2F5F9',
    secondary: '#8A93A3',
    tertiary: '#5A6273',
    inverse: '#0B0E14',
  },
  accent: {
    goal: '#2DD4BF',
  },
  discipline: {
    RUN: '#5B8DEF',
    STRENGTH: '#F5A524',
    HYROX_SIM: '#A78BFA',
    MOBILITY: '#4ADE80',
    REST: '#5A6273',
  },
  /** Work is deliberately muted. The user cannot move it, so it must not compete. */
  source: {
    WORK: '#6B7280',
    PERSONAL: '#22D3EE',
  },
  state: {
    onTrack: '#34D399',
    compromise: '#FBBF24',
    atRisk: '#F87171',
    neutral: '#8A93A3',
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
  gutter: 20,
} as const

export const radius = {
  sheet: 28,
  card: 20,
  inner: 12,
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

/** Two-stop gradients. Tuples, because expo-linear-gradient wants exactly two. */
export const gradient = {
  /** Rest-day card. Deep, calm, deliberately not celebratory. */
  rest: ['#16324F', '#101A2B'] as const,
} as const

export const scrim = 'rgba(0,0,0,0.6)'

export const layout = {
  headerExpanded: 88,
  headerCollapsed: 44,
  bubbleSize: 64,
  /** Minimum tap target — story 77. */
  minTapTarget: 44,
  /** Height of one hour in the week grid. */
  hourHeight: 56,
  /** Drag snaps to this many minutes. */
  snapMinutes: 15,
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
