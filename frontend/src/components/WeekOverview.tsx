import React from 'react'
import { StyleSheet, Text, View } from 'react-native'
import type { PlanWeek } from '@/domain/contract'
import { alpha, color, radius, space } from '@/design/tokens'
import { type } from '@/design/typography'
import { Chip } from './Chip'
import { Surface } from './Surface'

/**
 * The current week as segments — one per planned session, filled as they are
 * completed.
 *
 * Deliberately a different shape from the plan rail in the header: that one is
 * a continuous position through sixteen weeks, this one is a countable set of
 * sessions. Same accent, two scales, no ambiguity about which is which.
 */
export function WeekOverview({ week }: { week: PlanWeek }) {
  return (
    <Surface
      accessibilityRole="summary"
      accessibilityLabel={`Week ${week.weekNumber}, ${week.phase} phase: ${week.completedSessions} of ${week.targetSessions} sessions, ${week.completedDistanceKm} of ${week.targetDistanceKm} kilometres`}
    >
      <View style={styles.body}>
        <View style={styles.head}>
          <Text style={styles.title}>WEEK {week.weekNumber}</Text>
          <Chip label={week.phase} tint={color.accent.goal} tinted />
        </View>

        <View style={styles.segments}>
          {Array.from({ length: Math.max(1, week.targetSessions) }, (_, i) => (
            <View
              key={i}
              style={[styles.segment, i < week.completedSessions && styles.segmentDone]}
            />
          ))}
        </View>

        <View style={styles.stats}>
          <Stat
            label="SESSIONS"
            value={`${week.completedSessions}/${week.targetSessions}`}
          />
          <View style={styles.divider} />
          <Stat
            label="DISTANCE"
            value={`${week.completedDistanceKm}/${week.targetDistanceKm}`}
            unit="km"
          />
        </View>
      </View>
    </Surface>
  )
}

function Stat({
  label,
  value,
  unit,
}: {
  label: string
  value: string
  unit?: string
}) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>
        {value}
        {unit ? <Text style={styles.statUnit}> {unit}</Text> : null}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  body: {
    padding: space.xl,
    gap: space.lg,
  },
  head: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    ...type.caption,
    color: color.text.secondary,
  },
  segments: {
    flexDirection: 'row',
    gap: 5,
  },
  segment: {
    flex: 1,
    height: 5,
    borderRadius: radius.pill,
    backgroundColor: alpha(color.text.primary, 0.08),
  },
  segmentDone: {
    backgroundColor: color.accent.goal,
  },
  stats: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xl,
  },
  stat: { gap: 3 },
  statLabel: { ...type.micro },
  statValue: { ...type.data, fontSize: 17, color: color.text.primary },
  statUnit: { ...type.micro, color: color.text.tertiary },
  divider: {
    width: 1,
    height: 26,
    backgroundColor: color.border.faint,
  },
})
