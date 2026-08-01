import React from 'react'
import { StyleSheet, View } from 'react-native'
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg'
import { absoluteFill, color } from '@/design/tokens'

/**
 * Atmosphere behind the Today screen.
 *
 * Two very soft radial washes — accent from the top right, a cool one from the
 * lower left — over the base ink. At 8% and 6% they are below the threshold of
 * being noticed as gradients; what they do is stop a full screen of #0A0B0D
 * reading as flat black, and give the cards something to sit *on*.
 *
 * Pointer events pass straight through.
 */
export function Backdrop() {
  return (
    <View style={styles.root}>
      {/* Width and height are explicit: an <Svg> sized only by style falls
          back to the 300x150 intrinsic default, which painted the wash into
          the top-left corner and left a hard edge down the screen. */}
      <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id="voltWash" cx="86%" cy="2%" r="78%">
            <Stop offset="0" stopColor={color.accent.goal} stopOpacity={0.085} />
            <Stop offset="1" stopColor={color.accent.goal} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="coolWash" cx="-6%" cy="46%" r="70%">
            <Stop offset="0" stopColor={color.discipline.RUN} stopOpacity={0.07} />
            <Stop offset="1" stopColor={color.discipline.RUN} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#voltWash)" />
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#coolWash)" />
      </Svg>
    </View>
  )
}

const styles = StyleSheet.create({
  root: { ...absoluteFill, backgroundColor: color.bg.base, pointerEvents: 'none' },
})
