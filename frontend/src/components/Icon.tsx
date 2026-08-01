import React from 'react'
import Svg, { Circle, Path } from 'react-native-svg'
import { color } from '@/design/tokens'

/**
 * The icon set.
 *
 * Drawn here rather than pulled from an icon font because the whole set is
 * fifteen glyphs and a dependency would still need restyling. One 24pt grid,
 * one stroke weight, round caps and joins throughout — consistency across the
 * set matters far more than any individual glyph.
 *
 * Text glyphs (☀ ▦ ◷) were the previous approach. They render at the mercy of
 * the platform emoji font, which is the fastest way to make a considered
 * interface look unfinished.
 */

type Shape = { d: string } | { c: [number, number, number] }

const GLYPH = {
  sun: [
    { c: [12, 12, 4.1] },
    { d: 'M12 2.8v2.1' },
    { d: 'M12 19.1v2.1' },
    { d: 'M2.8 12h2.1' },
    { d: 'M19.1 12h2.1' },
    { d: 'M5.5 5.5l1.5 1.5' },
    { d: 'M17 17l1.5 1.5' },
    { d: 'M18.5 5.5L17 7' },
    { d: 'M7 17l-1.5 1.5' },
  ],
  calendar: [
    {
      d: 'M4.6 7.6a2.5 2.5 0 012.5-2.5h9.8a2.5 2.5 0 012.5 2.5v9.8a2.5 2.5 0 01-2.5 2.5H7.1a2.5 2.5 0 01-2.5-2.5z',
    },
    { d: 'M4.6 10.2h14.8' },
    { d: 'M8.6 3.2v3.4' },
    { d: 'M15.4 3.2v3.4' },
  ],
  chart: [
    { d: 'M4.2 19.4h15.6' },
    { d: 'M7.6 16V11.4' },
    { d: 'M12 16V6.8' },
    { d: 'M16.4 16v-6.2' },
  ],
  bell: [
    { d: 'M18 15.6V11a6 6 0 10-12 0v4.6L4.4 18.2h15.2z' },
    { d: 'M9.9 18.2a2.1 2.1 0 004.2 0' },
  ],
  spark: [
    { d: 'M12 3.4l1.75 4.85L18.6 10l-4.85 1.75L12 16.6l-1.75-4.85L5.4 10l4.85-1.75z' },
    { d: 'M18 15.2l.66 1.84 1.84.66-1.84.66L18 20.2l-.66-1.84-1.84-.66 1.84-.66z' },
  ],
  chevronRight: [{ d: 'M9.8 5.6l6.2 6.4-6.2 6.4' }],
  close: [{ d: 'M6.4 6.4l11.2 11.2' }, { d: 'M17.6 6.4L6.4 17.6' }],
  moon: [{ d: 'M19.6 14.9A8.1 8.1 0 019.1 4.4 8.1 8.1 0 1019.6 14.9z' }],
  check: [{ d: 'M5.2 12.7l4.4 4.3L18.8 6.8' }],
  alert: [
    { d: 'M12 4.3l8.1 14.4H3.9z' },
    { d: 'M12 9.6v4.2' },
    { d: 'M12 16.3h.02' },
  ],
  doc: [
    { d: 'M6.6 3.6h7.3l4.1 4.1v12.7H6.6z' },
    { d: 'M13.9 3.6v4.1h4.1' },
    { d: 'M9.6 12.6h5.8' },
    { d: 'M9.6 16h4.2' },
  ],
  timer: [
    { c: [12, 13.2, 7.4] },
    { d: 'M12 9.4v3.8l2.6 1.8' },
    { d: 'M9.6 2.9h4.8' },
  ],
  user: [
    { c: [12, 8.5, 3.6] },
    { d: 'M5.6 20c1.2-3.3 3.5-5 6.4-5s5.2 1.7 6.4 5' },
  ],
  pin: [
    { d: 'M12 20.8s6.1-6 6.1-10.2A6.1 6.1 0 105.9 10.6C5.9 14.8 12 20.8 12 20.8z' },
    { c: [12, 10.4, 2.2] },
  ],
  pulse: [{ d: 'M2.8 12.4h4.1l2.4-5.9 3.5 11.8 2.5-5.9h5.9' }],
  arrowUpRight: [{ d: 'M8.2 15.8l7.6-7.6' }, { d: 'M9.7 8.2h6.1v6.1' }],
} satisfies Record<string, Shape[]>

export type IconName = keyof typeof GLYPH

interface Props {
  name: IconName
  size?: number
  tint?: string
  /** Stroke weight, in the icon's own 24pt units. */
  weight?: number
}

export function Icon({ name, size = 20, tint = color.text.secondary, weight = 1.7 }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {GLYPH[name].map((shape, i) =>
        'd' in shape ? (
          <Path
            key={i}
            d={shape.d}
            stroke={tint}
            strokeWidth={weight}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        ) : (
          <Circle
            key={i}
            cx={shape.c[0]}
            cy={shape.c[1]}
            r={shape.c[2]}
            stroke={tint}
            strokeWidth={weight}
            fill="none"
          />
        ),
      )}
    </Svg>
  )
}
