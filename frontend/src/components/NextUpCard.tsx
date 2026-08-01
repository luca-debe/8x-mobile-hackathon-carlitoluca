import React from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated'
import { LinearGradient } from 'expo-linear-gradient'
import type { Commitment, Session } from '@/domain/contract'
import { haptic } from '@/design/haptics'
import { itemKindLabel, itemSubtitle, itemTint } from '@/design/items'
import { spring } from '@/design/motion'
import { alpha, color, layout, radius, space } from '@/design/tokens'
import { type } from '@/design/typography'
import { skipCost } from '@/plan/projection'
import {
  formatClock,
  formatDuration,
  formatGoalTime,
  formatRelativeDay,
} from '@/format/time'
import type { NextUp, UpcomingItem } from '@/today/nextUp'
import { Chip } from './Chip'
import { Icon } from './Icon'
import { RollingTime } from './RollingTime'
import { Surface } from './Surface'

/** The countdown window, matching `nextUp`'s `imminent` flag. Story 19. */
const IMMINENT_MINUTES = 120

function usePressScale() {
  const scale = useSharedValue(1)
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }))
  return {
    style,
    onPressIn: () => {
      scale.value = withSpring(0.985, spring.snappy)
    },
    onPressOut: () => {
      scale.value = withSpring(1, spring.snappy)
    },
  }
}

const minutesUntil = (start: Date, now: Date) =>
  Math.max(0, Math.round((start.getTime() - now.getTime()) / 60_000))

/** `117` → `"in 1h 57m"`. Under an hour drops the hour component. */
function formatCountdown(minutes: number): string {
  if (minutes < 60) return `in ${minutes}m`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest === 0 ? `in ${hours}h` : `in ${hours}h ${rest}m`
}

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

/**
 * The hero. Exactly one item, and the only thing on the screen sized like it
 * matters. SPEC.md § Screen anatomy — Today.
 */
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
  const end = new Date(entry.end)

  const accent = itemTint(entry, conflicted)
  const kindLabel = itemKindLabel(entry)

  const durationMinutes = isSession
    ? (entry as Session).durationMinutes
    : Math.round((end.getTime() - start.getTime()) / 60_000)

  // The hero has room for the full prose, so a session shows its description
  // rather than the distance summary the compact rows use.
  const detail = isSession ? (entry as Session).description : itemSubtitle(entry)

  const minutes = minutesUntil(start, now)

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
      <Surface corner={radius.hero} lifted>
        <AccentEdge tint={accent} />
        <View style={styles.body}>
          {/* The tap target stops short of the Resolve button. A card-wide
              pressable wrapping another button is invalid on web and
              ambiguous for a screen reader on native. */}
          <Pressable
            onPressIn={press.onPressIn}
            onPressOut={press.onPressOut}
            onPress={() => onPress(item)}
            accessibilityRole="button"
            accessibilityLabel={`Next up: ${entry.title}, ${formatRelativeDay(start, now)} at ${formatClock(start)}`}
            style={styles.tapZone}
          >
            <View style={styles.chipRow}>
              <Chip label={kindLabel} tint={accent} dot tinted />
              {imminent ? (
                <Chip label={formatCountdown(minutes)} tint={color.accent.goal} tinted />
              ) : null}
            </View>

            <Text style={styles.title} numberOfLines={2}>
              {entry.title}
            </Text>

            <Text style={styles.when}>
              {formatRelativeDay(start, now)}
              <Text style={styles.whenDim}>{'  ·  '}</Text>
              {formatClock(start)}–{formatClock(end)}
              <Text style={styles.whenDim}>{'  ·  '}</Text>
              {formatDuration(durationMinutes)}
            </Text>

            {detail ? (
              <>
                <View style={styles.rule} />
                <Text style={styles.detail} numberOfLines={2}>
                  {detail}
                </Text>
              </>
            ) : null}
          </Pressable>

          {conflicted ? (
            <View style={styles.costBlock}>
              <Text style={styles.costLabel}>IF DROPPED</Text>
              <View style={styles.costRow}>
                <Text style={styles.costFrom}>{formatGoalTime(projectedSeconds)}</Text>
                <Icon name="arrowUpRight" size={15} tint={color.state.atRisk} />
                <RollingTime seconds={droppedProjection} style={styles.costTo} />
              </View>
              <PrimaryAction label="Resolve" onPress={onResolve} />
            </View>
          ) : null}
        </View>

        {/* Time-to-start, as a hairline the width of the card. Only inside the
            countdown window, where it means something. */}
        {imminent ? (
          <View style={styles.timeTrack}>
            <View
              style={[
                styles.timeFill,
                {
                  width: `${Math.min(100, ((IMMINENT_MINUTES - minutes) / IMMINENT_MINUTES) * 100)}%`,
                },
              ]}
            />
          </View>
        ) : null}
      </Surface>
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
  const tint = color.discipline.MOBILITY

  return (
    <Surface corner={radius.hero} lifted>
      <AccentEdge tint={tint} />
      <View style={styles.body}>
        <View style={styles.chipRow}>
          <Chip label="Rest day" tint={tint} icon="moon" tinted />
        </View>

        {/* Plan reason, not reassurance. SPEC.md § Copy rules. */}
        <Text style={styles.reason}>{reason}</Text>

        {next ? (
          <>
            <View style={styles.rule} />
            <Pressable
              onPress={() => onPress(next)}
              accessibilityRole="button"
              accessibilityLabel={`Next: ${next.item.title}, ${formatRelativeDay(next.start, now)} at ${formatClock(next.start)}`}
              style={styles.nextRow}
            >
              <View
                style={[styles.nextDot, { backgroundColor: itemTint(next.item) }]}
              />
              <Text style={styles.nextTitle} numberOfLines={1}>
                {next.item.title}
              </Text>
              <Text style={styles.nextWhen}>
                {formatRelativeDay(next.start, now)} {formatClock(next.start)}
              </Text>
            </Pressable>
          </>
        ) : null}

        {/* A conflict elsewhere in the week still surfaces here rather than in
            a second card. "No separate inbox" — SPEC.md § Screen anatomy. */}
        {pendingConflict ? (
          <ConflictWell conflict={pendingConflict} onResolve={onResolve} />
        ) : null}
      </View>
    </Surface>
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
    <Surface corner={radius.hero} lifted>
      <AccentEdge tint={color.text.tertiary} />
      <View style={styles.body}>
        <View style={styles.chipRow}>
          <Chip label="Done today" icon="check" />
        </View>
        <Text style={styles.reason}>
          {completed} of {total} done today.
        </Text>
        {pendingConflict ? (
          <ConflictWell conflict={pendingConflict} onResolve={onResolve} />
        ) : null}
      </View>
    </Surface>
  )
}

// ---------------------------------------------------------------------------

/**
 * The left edge of the hero, in the item's own colour. Fades out downward so
 * it reads as a lit edge rather than a painted stripe.
 */
function AccentEdge({ tint }: { tint: string }) {
  return (
    <LinearGradient
      colors={[tint, alpha(tint, 0.12)]}
      start={{ x: 0, y: 0 }}
      end={{ x: 0, y: 1 }}
      style={styles.accentEdge}
    />
  )
}

function ConflictWell({
  conflict,
  onResolve,
}: {
  conflict: PendingConflict
  onResolve: () => void
}) {
  return (
    <View style={styles.well}>
      <Icon name="alert" size={17} tint={color.state.atRisk} />
      <View style={styles.wellText}>
        <Text style={styles.wellTitle} numberOfLines={1}>
          {conflict.title}
        </Text>
        <Text style={styles.wellWhen} numberOfLines={1}>
          {conflict.when}
        </Text>
      </View>
      <PrimaryAction label="Resolve" compact onPress={onResolve} />
    </View>
  )
}

/** The screen's single accented action. There is never more than one visible. */
function PrimaryAction({
  label,
  compact,
  onPress,
}: {
  label: string
  compact?: boolean
  onPress: () => void
}) {
  const press = usePressScale()
  return (
    <Animated.View style={press.style}>
      <Pressable
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        onPress={() => {
          haptic.commit()
          onPress()
        }}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={[styles.action, compact && styles.actionCompact]}
      >
        <Text style={styles.actionLabel}>{label}</Text>
      </Pressable>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  body: {
    padding: space.xl,
    paddingLeft: space.xl + 6,
    gap: space.md,
  },
  tapZone: { gap: space.md },
  accentEdge: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 3,
  },

  chipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  title: {
    ...type.serifTitle,
    marginTop: -2,
  },
  reason: {
    ...type.serifTitle,
    marginTop: -2,
  },
  when: {
    ...type.data,
    color: color.text.secondary,
    marginTop: -4,
  },
  whenDim: { color: color.text.tertiary },

  rule: {
    height: 1,
    backgroundColor: color.border.faint,
  },
  detail: {
    ...type.subhead,
    color: color.text.tertiary,
    flex: 1,
  },

  costBlock: {
    gap: space.sm,
    paddingTop: space.xs,
  },
  costLabel: { ...type.caption },
  costRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  costFrom: {
    ...type.data,
    fontSize: 19,
    lineHeight: 24,
    color: color.text.tertiary,
  },
  costTo: {
    ...type.data,
    fontSize: 19,
    lineHeight: 24,
    color: color.state.atRisk,
  },

  timeTrack: {
    height: 2,
    backgroundColor: color.border.faint,
  },
  timeFill: {
    height: 2,
    /* Held back from full accent: this restates the countdown chip as a
       peripheral cue, so it must not out-shout the action below it. */
    backgroundColor: color.accent.deep,
  },

  nextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: layout.minTapTarget,
  },
  nextDot: {
    width: 6,
    height: 6,
    borderRadius: radius.pill,
  },
  nextTitle: {
    ...type.body,
    color: color.text.primary,
    flex: 1,
  },
  nextWhen: {
    ...type.data,
    fontSize: 13,
    color: color.text.tertiary,
  },

  well: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    marginTop: space.xs,
    padding: space.md,
    paddingLeft: space.lg,
    borderRadius: radius.inner,
    backgroundColor: alpha(color.state.atRisk, 0.07),
    borderWidth: 1,
    borderColor: alpha(color.state.atRisk, 0.24),
  },
  wellText: { flex: 1, gap: 1 },
  wellTitle: { ...type.headline, fontSize: 15 },
  wellWhen: { ...type.data, fontSize: 12, color: color.text.tertiary },

  action: {
    backgroundColor: color.accent.goal,
    borderRadius: radius.pill,
    paddingVertical: space.md + 1,
    paddingHorizontal: space.xxl,
    alignItems: 'center',
  },
  actionCompact: {
    height: layout.minTapTarget,
    paddingVertical: 0,
    paddingHorizontal: space.lg,
    justifyContent: 'center',
  },
  actionLabel: {
    ...type.micro,
    color: color.text.inverse,
    textTransform: 'uppercase',
  },
})
