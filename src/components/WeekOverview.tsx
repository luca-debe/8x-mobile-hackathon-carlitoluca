import React from 'react'
import { StyleSheet, Text, View } from 'react-native'
import type { PlanWeek } from '@/domain/contract'
import { color, radius, space } from '@/design/tokens'
import { type } from '@/design/typography'

/** Segmented completion bar for the current week. */
export function WeekOverview({ week }: { week: PlanWeek }) {
  return (
    <View
      style={styles.card}
      accessibilityRole="summary"
      accessibilityLabel={`Week ${week.weekNumber}: ${week.completedSessions} of ${week.targetSessions} sessions, ${week.completedDistanceKm} of ${week.targetDistanceKm} kilometres`}
    >
      <View style={styles.head}>
        <Text style={styles.title}>WEEK {week.weekNumber} OVERVIEW</Text>
        <Text style={styles.phase}>{week.phase}</Text>
      </View>

      <View style={styles.segments}>
        {Array.from({ length: week.targetSessions }, (_, i) => (
          <View
            key={i}
            style={[styles.segment, i < week.completedSessions && styles.segmentDone]}
          />
        ))}
      </View>

      <View style={styles.stats}>
        <Text style={styles.stat}>
          Workouts:{' '}
          <Text style={styles.statValue}>
            {week.completedSessions}/{week.targetSessions}
          </Text>
        </Text>
        <Text style={styles.stat}>
          Distance:{' '}
          <Text style={styles.statValue}>
            {week.completedDistanceKm}/{week.targetDistanceKm}KM
          </Text>
        </Text>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: color.bg.surface,
    borderRadius: radius.card,
    padding: space.xl,
    gap: space.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.border.hairline,
  },
  head: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    ...type.caption,
  },
  phase: {
    ...type.caption,
    color: color.accent.goal,
  },
  segments: {
    flexDirection: 'row',
    gap: space.xs,
  },
  segment: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: color.bg.elevated,
  },
  segmentDone: {
    backgroundColor: color.text.primary,
  },
  stats: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  stat: {
    ...type.subhead,
    color: color.text.tertiary,
  },
  statValue: {
    color: color.text.primary,
    fontWeight: '700',
  },
})
