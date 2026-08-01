import React from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { PlanPhase } from '@/domain/contract'
import { GoalRing } from '@/components/GoalRing'
import { color, radius, space } from '@/design/tokens'
import { type } from '@/design/typography'
import { formatGoalTime } from '@/format/time'
import {
  type ProjectionStatus,
  projectionStatus,
} from '@/plan/projection'
import { plan, usePlanStore } from '@/runtime/store'
import { now as clockNow } from '@/runtime/clock'

const STATUS_TINT: Record<ProjectionStatus, string> = {
  ON_TRACK: color.state.onTrack,
  COMPROMISE: color.state.compromise,
  AT_RISK: color.state.atRisk,
}

const PHASE_TINT: Record<PlanPhase, string> = {
  BASE: color.discipline.MOBILITY,
  BUILD: color.discipline.RUN,
  PEAK: color.discipline.HYROX_SIM,
  TAPER: color.discipline.STRENGTH,
  RACE: color.accent.goal,
}

export default function PlanScreen() {
  const insets = useSafeAreaInsets()
  const goal = usePlanStore((s) => s.goal)
  const now = clockNow()

  const daysToRace = Math.ceil(
    (new Date(goal.raceDate).getTime() - now.getTime()) / 86_400_000,
  )
  const behind = goal.currentProjectedTimeSeconds - goal.targetTimeSeconds
  const status = projectionStatus(
    goal.currentProjectedTimeSeconds,
    goal.targetTimeSeconds,
  )

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + space.xl, paddingBottom: insets.bottom + 100 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.hero}>
        <Text style={styles.eyebrow}>{goal.raceName.toUpperCase()}</Text>
        <Text style={styles.days}>{daysToRace} days</Text>
        <Text style={styles.raceDate}>
          {new Date(goal.raceDate).toDateString()}
        </Text>
      </View>

      <View style={styles.targetCard}>
        <View style={styles.targetRow}>
          <View>
            <Text style={styles.eyebrow}>TARGET</Text>
            <Text style={styles.targetValue}>
              {formatGoalTime(goal.targetTimeSeconds)}
            </Text>
          </View>
          <View style={styles.targetRight}>
            <Text style={styles.eyebrow}>PROJECTED</Text>
            <Text
              style={[
                styles.targetValue,
                { color: STATUS_TINT[status] },
              ]}
            >
              {formatGoalTime(goal.currentProjectedTimeSeconds)}
            </Text>
          </View>
        </View>
        <Text style={styles.targetNote}>
          {behind > 0
            ? `${behind}s over target. ${goal.skipBudgetRemaining} skip${goal.skipBudgetRemaining === 1 ? '' : 's'} of margin remain.`
            : `On target. ${goal.skipBudgetRemaining} skip${goal.skipBudgetRemaining === 1 ? '' : 's'} of margin remain.`}
        </Text>
      </View>

      <View style={styles.section}>
        <Text style={styles.eyebrow}>PERIODIZATION</Text>
        {plan.weeks.map((week) => {
          const isCurrent = week.weekNumber === plan.currentWeek
          return (
            <View
              key={week.weekNumber}
              style={[styles.week, isCurrent && styles.weekCurrent]}
            >
              <View
                style={[styles.phaseBar, { backgroundColor: PHASE_TINT[week.phase] }]}
              />
              <View style={styles.weekBody}>
                <Text style={styles.weekTitle}>
                  Week {week.weekNumber} · {week.phase}
                </Text>
                <Text style={styles.weekMeta}>
                  {week.targetSessions} sessions · {week.targetDistanceKm}km
                </Text>
              </View>
              {isCurrent ? (
                <GoalRing
                  progress={week.completedSessions / week.targetSessions}
                  size={26}
                />
              ) : null}
            </View>
          )
        })}
        <Text style={styles.footnote}>
          Weeks 14 to 20 are stubbed in the fixture. Real plan generation is
          backend work.
        </Text>
      </View>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.bg.base },
  content: { paddingHorizontal: space.gutter, gap: space.section },
  hero: { gap: space.xs },
  eyebrow: { ...type.caption },
  days: { ...type.display, color: color.accent.goal },
  raceDate: { ...type.callout, color: color.text.secondary },
  targetCard: {
    backgroundColor: color.bg.surface,
    borderRadius: radius.card,
    padding: space.xl,
    gap: space.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.border.hairline,
  },
  targetRow: { flexDirection: 'row', justifyContent: 'space-between' },
  targetRight: { alignItems: 'flex-end' },
  targetValue: { ...type.title1, fontVariant: ['tabular-nums'] },
  targetNote: { ...type.subhead, color: color.text.tertiary },
  section: { gap: space.md },
  week: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: color.bg.surface,
    borderRadius: radius.inner,
    padding: space.lg,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  weekCurrent: { borderColor: color.accent.goal },
  phaseBar: { width: 3, height: 32, borderRadius: 2 },
  weekBody: { flex: 1, gap: 2 },
  weekTitle: { ...type.headline },
  weekMeta: { ...type.subhead, color: color.text.tertiary },
  footnote: { ...type.subhead, color: color.text.tertiary, marginTop: space.sm },
})
