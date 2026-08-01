import React from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated'
import { LinearGradient } from 'expo-linear-gradient'
import type { Commitment, Session } from '@/domain/contract'
import { spring } from '@/design/motion'
import { alpha, color, gradient, radius, space } from '@/design/tokens'
import { type } from '@/design/typography'
import { skipCost } from '@/plan/projection'
import {
  formatClock,
  formatDuration,
  formatGoalTime,
  formatRelativeDay,
} from '@/format/time'
import type { NextUp, UpcomingItem } from '@/today/nextUp'

const SESSION_ROLE: Record<Session['sessionType'], string> = {
  LONG_RUN: 'Long Run',
  TEMPO: 'Tempo',
  INTERVALS: 'Intervals',
  EASY: 'Easy',
  RECOVERY: 'Recovery',
  STEADY: 'Steady',
  RACE_PACE: 'Race Pace',
  STRENGTH: 'Strength',
  MOBILITY: 'Mobility',
  SIMULATION: 'Simulation',
  RACE: 'Race Day',
  REST: 'Rest',
}

function usePressScale() {
  const scale = useSharedValue(1)
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }))
  return {
    style,
    onPressIn: () => {
      scale.value = withSpring(0.98, spring.snappy)
    },
    onPressOut: () => {
      scale.value = withSpring(1, spring.snappy)
    },
  }
}

const minutesUntil = (start: Date, now: Date) =>
  Math.max(0, Math.round((start.getTime() - now.getTime()) / 60_000))

/** A conflict elsewhere in the week, surfaced on the rest/done card. */
export interface PendingConflict {
  title: string
  /** Human-readable slot, e.g. "Tuesday 19:00". */
  when: string
}

interface Props {
  state: NextUp
  now: Date
  projectedSeconds: number
  conflictProjectedSeconds: number | null
  /** Set when a session is in conflict but is not itself the next item. */
  pendingConflict: PendingConflict | null
  onPress: (item: UpcomingItem) => void
  onResolve: () => void
}

export function NextUpCard(props: Props) {
  const { state } = props
  if (state.kind === 'REST') return <RestCard {...props} reason={state.reason} />
  if (state.kind === 'DONE')
    return (
      <DoneCard
        completed={state.completed}
        total={state.total}
        pendingConflict={props.pendingConflict}
        onResolve={props.onResolve}
      />
    )
  return <ItemCard {...props} item={state.next} />
}

// ---------------------------------------------------------------------------

function ItemCard({
  item,
  now,
  projectedSeconds,
  conflictProjectedSeconds,
  onPress,
  onResolve,
}: Props & { item: UpcomingItem }) {
  const press = usePressScale()
  const { item: entry, start, conflicted, imminent } = item
  const isSession = entry.kind === 'SESSION'

  const accent = conflicted
    ? color.state.atRisk
    : isSession
      ? color.discipline[(entry as Session).discipline]
      : color.source[(entry as Commitment).source]

  const duration = isSession
    ? formatDuration((entry as Session).durationMinutes)
    : formatDuration(
        Math.round(
          (new Date(entry.end).getTime() - new Date(entry.start).getTime()) / 60_000,
        ),
      )

  const subtitle = isSession
    ? `${SESSION_ROLE[(entry as Session).sessionType]} · ${(entry as Session).description}`
    : ((entry as Commitment).location ?? 'No location')

  // The resolver's do-nothing number is authoritative, but it only arrives
  // once the sheet has been opened. Until then, fall back to the local skip
  // estimate rather than repeating the current projection — rendering
  // "1:29:12 → 1:29:12" would say a dropped session is free, which is the one
  // thing this card exists to deny.
  const droppedProjection =
    conflictProjectedSeconds ??
    (isSession ? projectedSeconds + skipCost(entry as Session) : projectedSeconds)

  return (
    <Animated.View style={press.style}>
      <Pressable
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        onPress={() => onPress(item)}
        accessibilityRole="button"
        accessibilityLabel={`Next up: ${entry.title}, ${formatRelativeDay(start, now)} at ${formatClock(start)}`}
        style={styles.card}
      >
        <View style={[styles.accentBar, { backgroundColor: accent }]} />
        <View style={styles.cardBody}>
          <View style={styles.cardHead}>
            <Text style={styles.title} numberOfLines={2}>
              {entry.title}
            </Text>
            {isSession && !conflicted ? <View style={styles.checkCircle} /> : null}
          </View>

          <Text style={styles.meta}>
            {formatRelativeDay(start, now)} {formatClock(start)} · {duration}
            {imminent ? ` · in ${minutesUntil(start, now)}m` : ''}
          </Text>

          <Text style={styles.subtitle} numberOfLines={2}>
            {subtitle}
          </Text>

          {conflicted ? (
            <View style={styles.conflictBlock}>
              <View style={styles.costRow}>
                <Text style={styles.costLabel}>IF DROPPED</Text>
                <Text style={styles.costValue}>
                  {formatGoalTime(projectedSeconds)}
                  <Text style={styles.costArrow}>{'  →  '}</Text>
                  <Text style={styles.costAtRisk}>
                    {formatGoalTime(droppedProjection)}
                  </Text>
                </Text>
              </View>
              <Pressable
                onPress={onResolve}
                accessibilityRole="button"
                style={styles.resolveButton}
              >
                <Text style={styles.resolveLabel}>Resolve</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </Pressable>
    </Animated.View>
  )
}

// ---------------------------------------------------------------------------

function RestCard({
  reason,
  state,
  now,
  pendingConflict,
  onPress,
  onResolve,
}: Props & { reason: string }) {
  const next = state.kind === 'REST' ? state.next : null

  return (
    <LinearGradient
      colors={gradient.rest}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.restCard}
    >
      <Text style={styles.restTitle}>Rest day</Text>
      {/* Plan reason, not reassurance. SPEC.md § Copy rules. */}
      <Text style={styles.restReason}>{reason}</Text>

      {next ? (
        <Pressable
          onPress={() => onPress(next)}
          accessibilityRole="button"
          style={styles.restNext}
        >
          <View
            style={[
              styles.restNextDot,
              {
                backgroundColor:
                  next.item.kind === 'SESSION'
                    ? color.discipline[(next.item as Session).discipline]
                    : color.source[(next.item as Commitment).source],
              },
            ]}
          />
          <Text style={styles.restNextText} numberOfLines={1}>
            Next: {next.item.title} · {formatRelativeDay(next.start, now)}{' '}
            {formatClock(next.start)}
          </Text>
        </Pressable>
      ) : null}

      {/* A conflict elsewhere in the week still surfaces here rather than in a
          second card. "No separate inbox" — SPEC.md § Screen anatomy. */}
      {pendingConflict ? (
        <Pressable
          onPress={onResolve}
          accessibilityRole="button"
          accessibilityLabel={`${pendingConflict.title} is in conflict. Resolve.`}
          style={styles.restConflict}
        >
          <View style={styles.restConflictDot} />
          <Text style={styles.restConflictText} numberOfLines={2}>
            {pendingConflict.title} · {pendingConflict.when}
          </Text>
          <Text style={styles.restConflictCta}>Resolve</Text>
        </Pressable>
      ) : null}
    </LinearGradient>
  )
}

// ---------------------------------------------------------------------------

function DoneCard({
  completed,
  total,
  pendingConflict,
  onResolve,
}: {
  completed: number
  total: number
  pendingConflict: PendingConflict | null
  onResolve: () => void
}) {
  // A settled line, not a congratulation. SPEC.md § Screen anatomy.
  return (
    <View style={styles.doneCard}>
      <Text style={styles.doneText}>
        {completed} of {total} done today.
      </Text>
      {pendingConflict ? (
        <Pressable
          onPress={onResolve}
          accessibilityRole="button"
          style={styles.restConflict}
        >
          <View style={styles.restConflictDot} />
          <Text style={styles.restConflictText} numberOfLines={2}>
            {pendingConflict.title} · {pendingConflict.when}
          </Text>
          <Text style={styles.restConflictCta}>Resolve</Text>
        </Pressable>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    backgroundColor: color.bg.surface,
    borderRadius: radius.card,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.border.hairline,
  },
  accentBar: {
    width: 4,
  },
  cardBody: {
    flex: 1,
    padding: space.xl,
    gap: space.xs,
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: space.md,
  },
  title: {
    ...type.title2,
    flex: 1,
  },
  checkCircle: {
    width: 24,
    height: 24,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: color.border.strong,
    marginTop: 2,
  },
  meta: {
    ...type.callout,
    color: color.text.secondary,
  },
  subtitle: {
    ...type.subhead,
    color: color.text.tertiary,
  },
  conflictBlock: {
    marginTop: space.md,
    paddingTop: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.border.hairline,
    gap: space.md,
  },
  costRow: {
    gap: space.xs,
  },
  costLabel: {
    ...type.caption,
  },
  costValue: {
    ...type.headline,
    color: color.text.secondary,
    fontVariant: ['tabular-nums'],
  },
  costArrow: {
    color: color.text.tertiary,
  },
  costAtRisk: {
    color: color.state.atRisk,
    fontWeight: '700',
  },
  resolveButton: {
    backgroundColor: color.text.primary,
    borderRadius: radius.pill,
    paddingVertical: space.md,
    alignItems: 'center',
  },
  resolveLabel: {
    ...type.headline,
    color: color.text.inverse,
  },
  restCard: {
    borderRadius: radius.card,
    padding: space.xl,
    gap: space.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.border.hairline,
  },
  restTitle: {
    ...type.title2,
  },
  restReason: {
    ...type.callout,
    color: color.text.secondary,
  },
  restNext: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    marginTop: space.md,
    paddingTop: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.border.hairline,
  },
  restNextDot: {
    width: 6,
    height: 6,
    borderRadius: radius.pill,
  },
  restNextText: {
    ...type.subhead,
    color: color.text.secondary,
    flex: 1,
  },
  restConflict: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    marginTop: space.md,
    paddingTop: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: alpha(color.state.atRisk, 0.35),
  },
  restConflictDot: {
    width: 8,
    height: 8,
    borderRadius: radius.pill,
    backgroundColor: color.state.atRisk,
  },
  restConflictText: {
    ...type.subhead,
    color: color.text.primary,
    flex: 1,
  },
  restConflictCta: {
    ...type.caption,
    color: color.state.atRisk,
  },
  doneCard: {
    backgroundColor: color.bg.surface,
    borderRadius: radius.card,
    padding: space.xl,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.border.hairline,
  },
  doneText: {
    ...type.headline,
    color: color.text.secondary,
  },
})
