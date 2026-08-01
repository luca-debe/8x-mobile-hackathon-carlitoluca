import React from 'react'
import { View } from 'react-native'
import Svg, { Circle } from 'react-native-svg'
import { color } from '@/design/tokens'

interface Props {
  /** 0..1 */
  progress: number
  size?: number
  strokeWidth?: number
  tint?: string
}

/**
 * Progress through the plan. Persistent in the header so the objective is
 * always in view. Story 27.
 */
export function GoalRing({
  progress,
  size = 24,
  strokeWidth = 3,
  tint = color.accent.goal,
}: Props) {
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius
  const clamped = Math.max(0, Math.min(1, progress))

  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={color.border.strong}
          strokeWidth={strokeWidth}
          fill="none"
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={tint}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - clamped)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
    </View>
  )
}
