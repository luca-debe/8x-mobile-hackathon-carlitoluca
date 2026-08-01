import React from 'react'
import { StyleSheet, Text, View, type ViewStyle } from 'react-native'
import { alpha, color, radius, space } from '@/design/tokens'
import { type } from '@/design/typography'
import { Icon, type IconName } from './Icon'

interface Props {
  label: string
  /** Tints the dot, the icon and the text. Defaults to secondary grey. */
  tint?: string
  /** A 5pt dot ahead of the label — for discipline and source. */
  dot?: boolean
  icon?: IconName
  /** Fills the chip with the tint at low opacity instead of the neutral well. */
  tinted?: boolean
  style?: ViewStyle
}

/** Metadata pill. Mono, uppercase, small — a readout, never a button. */
export function Chip({ label, tint, dot, icon, tinted, style }: Props) {
  const fg = tint ?? color.text.secondary
  return (
    <View
      style={[
        styles.chip,
        tinted && {
          backgroundColor: alpha(fg, 0.12),
          borderColor: alpha(fg, 0.26),
        },
        style,
      ]}
    >
      {dot ? <View style={[styles.dot, { backgroundColor: fg }]} /> : null}
      {icon ? <Icon name={icon} size={12} tint={fg} weight={2} /> : null}
      <Text style={[styles.label, { color: fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: space.sm + 1,
    height: 24,
    borderRadius: radius.chip,
    backgroundColor: color.bg.raised,
    borderWidth: 1,
    borderColor: color.border.faint,
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: radius.pill,
  },
  label: {
    ...type.micro,
    textTransform: 'uppercase',
  },
})
