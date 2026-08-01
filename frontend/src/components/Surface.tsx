import React from 'react'
import {
  StyleSheet,
  View,
  type StyleProp,
  type ViewProps,
  type ViewStyle,
} from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import { absoluteFill, color, gradient, radius, shadow } from '@/design/tokens'

interface Props extends ViewProps {
  style?: StyleProp<ViewStyle>
  /** Defaults to the card radius. */
  corner?: number
  /** Adds the one permitted shadow. Reserve it for genuinely lifted things. */
  lifted?: boolean
  children?: React.ReactNode
}

/**
 * Every card on the Today screen.
 *
 * Depth comes from surface lightness rather than shadow (SPEC.md § Depth), so
 * a card is a near-black vertical gradient plus a hairline border. The detail
 * that makes it read as a physical panel rather than a grey rectangle is the
 * 1px specular line along the top edge — the same trick a bevel plays, at a
 * twentieth of the visual cost.
 */
export function Surface({
  style,
  corner = radius.card,
  lifted,
  children,
  ...rest
}: Props) {
  return (
    <View
      {...rest}
      style={[
        styles.root,
        { borderRadius: corner },
        lifted ? shadow.lifted : null,
        style,
      ]}
    >
      <LinearGradient
        colors={gradient.card}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.7, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <LinearGradient
        colors={gradient.edge}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.edge}
      />
      {children}
    </View>
  )
}

const styles = StyleSheet.create({
  root: {
    backgroundColor: color.bg.elevated,
    borderWidth: 1,
    borderColor: color.border.hairline,
    overflow: 'hidden',
  },
  edge: {
    ...absoluteFill,
    bottom: undefined,
    height: 1,
  },
})
