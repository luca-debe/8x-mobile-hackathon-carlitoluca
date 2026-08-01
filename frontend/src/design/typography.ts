import { TextStyle } from 'react-native'
import { font } from './fonts'
import { color } from './tokens'

/**
 * Type scale. SPEC.md § Design system.
 *
 * Three families, each with one job — see `fonts.ts`. Weight is carried by the
 * family name, so no style in here sets `fontWeight`.
 */

const TABULAR: TextStyle = { fontVariant: ['tabular-nums'] }

export const type = {
  // -- Serif. The human voice: greetings and one headline per surface. ------

  /** The greeting. Largest thing on the screen and the only thing that big. */
  serifHero: {
    fontFamily: font.serif,
    fontSize: 42,
    lineHeight: 46,
    letterSpacing: -1,
    color: color.text.primary,
  },
  /** Hero-card titles. */
  serifTitle: {
    fontFamily: font.serif,
    fontSize: 31,
    lineHeight: 35,
    letterSpacing: -0.5,
    color: color.text.primary,
  },
  serifCard: {
    fontFamily: font.serif,
    fontSize: 24,
    lineHeight: 28,
    letterSpacing: -0.3,
    color: color.text.primary,
  },

  // -- Sans. The interface voice. -------------------------------------------

  display: {
    fontFamily: font.sansBold,
    fontSize: 32,
    lineHeight: 37,
    letterSpacing: -0.7,
    color: color.text.primary,
  },
  title1: {
    fontFamily: font.sansBold,
    fontSize: 26,
    lineHeight: 31,
    letterSpacing: -0.5,
    color: color.text.primary,
  },
  title2: {
    fontFamily: font.sansSemibold,
    fontSize: 20,
    lineHeight: 25,
    letterSpacing: -0.3,
    color: color.text.primary,
  },
  headline: {
    fontFamily: font.sansSemibold,
    fontSize: 16,
    lineHeight: 21,
    letterSpacing: -0.1,
    color: color.text.primary,
  },
  body: {
    fontFamily: font.sans,
    fontSize: 15,
    lineHeight: 21,
    letterSpacing: 0,
    color: color.text.primary,
  },
  callout: {
    fontFamily: font.sans,
    fontSize: 14,
    lineHeight: 19,
    letterSpacing: 0,
    color: color.text.secondary,
  },
  subhead: {
    fontFamily: font.sansMedium,
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: 0,
    color: color.text.secondary,
  },

  // -- Mono. The instrument voice: labels and every number. -----------------

  /** Section labels. Always uppercase at the call site. */
  caption: {
    fontFamily: font.monoMedium,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 1.5,
    color: color.text.tertiary,
  },
  /** Day initials, chip text, anything below the caption. */
  micro: {
    fontFamily: font.monoMedium,
    fontSize: 10,
    lineHeight: 13,
    letterSpacing: 1.1,
    color: color.text.tertiary,
  },
  /** Times, durations, dates. The default readout. */
  data: {
    ...TABULAR,
    fontFamily: font.mono,
    fontSize: 14,
    lineHeight: 19,
    letterSpacing: -0.2,
    color: color.text.secondary,
  },
  /** Metric-card values. */
  dataLarge: {
    ...TABULAR,
    fontFamily: font.monoMedium,
    fontSize: 28,
    lineHeight: 32,
    letterSpacing: -1.2,
    color: color.text.primary,
  },
  /** The projected finish, and nothing else. */
  dataHero: {
    ...TABULAR,
    fontFamily: font.monoMedium,
    fontSize: 40,
    lineHeight: 44,
    letterSpacing: -1.8,
    color: color.text.primary,
  },
  /** Text inside week-grid blocks, which are only ~44pt wide. */
  gridBlock: {
    fontFamily: font.sansSemibold,
    fontSize: 10,
    lineHeight: 12,
    letterSpacing: 0,
    color: color.text.primary,
  },
  /** Hour gutter and all-day chips in the week grid. */
  gridLabel: {
    ...TABULAR,
    fontFamily: font.mono,
    fontSize: 9,
    lineHeight: 11,
    letterSpacing: 0,
    color: color.text.tertiary,
  },
} satisfies Record<string, TextStyle>
