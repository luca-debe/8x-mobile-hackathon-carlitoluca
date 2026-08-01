import { TextStyle } from 'react-native'
import { color } from './tokens'

/**
 * Type scale. SPEC.md § Design system.
 * System font, tight tracking on large sizes.
 */
export const type = {
  display: {
    fontSize: 34,
    lineHeight: 40,
    letterSpacing: -0.5,
    fontWeight: '700',
    color: color.text.primary,
  },
  title1: {
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.3,
    fontWeight: '700',
    color: color.text.primary,
  },
  title2: {
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.2,
    fontWeight: '600',
    color: color.text.primary,
  },
  headline: {
    fontSize: 17,
    lineHeight: 22,
    letterSpacing: -0.1,
    fontWeight: '600',
    color: color.text.primary,
  },
  body: {
    fontSize: 16,
    lineHeight: 22,
    letterSpacing: 0,
    fontWeight: '400',
    color: color.text.primary,
  },
  callout: {
    fontSize: 15,
    lineHeight: 20,
    letterSpacing: 0,
    fontWeight: '400',
    color: color.text.secondary,
  },
  subhead: {
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: 0,
    fontWeight: '500',
    color: color.text.secondary,
  },
  /** Section labels. Always uppercase at the call site. */
  caption: {
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.6,
    fontWeight: '500',
    color: color.text.tertiary,
  },
  /** Week-strip day labels. Below the main scale but still on it. */
  micro: {
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.4,
    fontWeight: '500',
    color: color.text.tertiary,
  },
  /** Text inside week-grid blocks, which are only ~44pt wide. */
  gridBlock: {
    fontSize: 10,
    lineHeight: 12,
    letterSpacing: 0,
    fontWeight: '600',
    color: color.text.primary,
  },
  /** Hour gutter and all-day chips in the week grid. */
  gridLabel: {
    fontSize: 9,
    lineHeight: 11,
    letterSpacing: 0,
    fontWeight: '500',
    color: color.text.tertiary,
  },
} satisfies Record<string, TextStyle>
