import React, { useCallback, useMemo, useState } from 'react'
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated'
import type { CalendarItem, Commitment, Session } from '@/domain/contract'
import { haptic } from '@/design/haptics'
import { duration as motionDuration, spring } from '@/design/motion'
import { alpha, color, layout, radius, space } from '@/design/tokens'
import { type } from '@/design/typography'
import { WEEKDAY_INITIAL, dayIndexOf, mondayFirstIndex } from '@/format/dates'
import { formatDelta } from '@/format/time'

const DAY_START_HOUR = 5
const DAY_END_HOUR = 22
const HOURS = DAY_END_HOUR - DAY_START_HOUR
const TIME_GUTTER = 44
const H = layout.hourHeight
const SNAP = layout.snapMinutes

export type WeekFilter = 'ALL' | 'TRAINING' | 'WORK'

export interface DropPreview {
  dayIndex: number
  minutesFromDayStart: number
}

interface Props {
  days: Date[]
  sessions: Session[]
  commitments: Commitment[]
  filter: WeekFilter
  /** Live cost preview while a block is in the air. Null when idle. */
  previewDelta: number | null
  onPreview: (sessionId: string, start: Date) => void
  onDrop: (sessionId: string, start: Date) => void
  onDragEnd: () => void
  onTapItem: (item: CalendarItem) => void
}

const minutesFromDayStart = (d: Date) =>
  (d.getHours() - DAY_START_HOUR) * 60 + d.getMinutes()

const yFor = (d: Date) => (minutesFromDayStart(d) / 60) * H

const durationMinutes = (item: CalendarItem) =>
  Math.round((new Date(item.end).getTime() - new Date(item.start).getTime()) / 60_000)

/**
 * Time-gridded week. Fixed commitments are recessive; movable sessions carry a
 * discipline accent and can be dragged. SPEC.md § Signature interactions,
 * stories 31-41.
 */
export function WeekGrid({
  days,
  sessions,
  commitments,
  filter,
  previewDelta,
  onPreview,
  onDrop,
  onDragEnd,
  onTapItem,
}: Props) {
  const { width } = useWindowDimensions()
  const colWidth = (width - TIME_GUTTER - space.sm) / 7
  const [draggingId, setDraggingId] = useState<string | null>(null)

  const visibleSessions = filter === 'WORK' ? [] : sessions
  const visibleCommitments = filter === 'TRAINING' ? [] : commitments

  return (
    <View style={styles.root}>
      <View style={styles.dayHeader}>
        <View style={{ width: TIME_GUTTER }} />
        {days.map((d) => (
          <View key={d.toISOString()} style={{ width: colWidth, alignItems: 'center' }}>
            <Text style={styles.dayHeaderLabel}>
              {WEEKDAY_INITIAL[mondayFirstIndex(d)]}
            </Text>
            <Text style={styles.dayHeaderDate}>{d.getDate()}</Text>
          </View>
        ))}
      </View>

      <ScrollView
        contentContainerStyle={{ height: HOURS * H + space.section }}
        showsVerticalScrollIndicator={false}
        scrollEnabled={draggingId === null}
      >
        <View style={styles.grid}>
          {Array.from({ length: HOURS + 1 }, (_, i) => (
            <View key={i} style={[styles.hourRow, { top: i * H }]}>
              <Text style={styles.hourLabel}>
                {String(DAY_START_HOUR + i).padStart(2, '0')}:00
              </Text>
              <View style={styles.hourLine} />
            </View>
          ))}

          {visibleCommitments.map((c) => {
            const start = new Date(c.start)
            const dayIndex = dayIndexOf(days, start)
            if (dayIndex < 0) return null
            if (c.isAllDay) {
              return (
                <View
                  key={c.id}
                  style={[
                    styles.allDay,
                    { left: TIME_GUTTER + dayIndex * colWidth, width: colWidth - 2 },
                  ]}
                >
                  <Text style={styles.allDayText} numberOfLines={2}>
                    {c.title}
                  </Text>
                </View>
              )
            }
            return (
              <CommitmentBlock
                key={c.id}
                commitment={c}
                left={TIME_GUTTER + dayIndex * colWidth}
                width={colWidth - 2}
                onTap={onTapItem}
              />
            )
          })}

          {visibleSessions.map((s) => {
            const start = new Date(s.start)
            const dayIndex = dayIndexOf(days, start)
            if (dayIndex < 0) return null
            return (
              <SessionBlock
                key={s.id}
                session={s}
                days={days}
                dayIndex={dayIndex}
                colWidth={colWidth}
                isDragging={draggingId === s.id}
                previewDelta={previewDelta}
                onPickUp={setDraggingId}
                onPreview={onPreview}
                onDrop={onDrop}
                onDragEnd={() => {
                  setDraggingId(null)
                  onDragEnd()
                }}
                onTap={onTapItem}
              />
            )
          })}
        </View>
      </ScrollView>
    </View>
  )
}

// ---------------------------------------------------------------------------

function CommitmentBlock({
  commitment,
  left,
  width,
  onTap,
}: {
  commitment: Commitment
  left: number
  width: number
  onTap: (item: CalendarItem) => void
}) {
  const start = new Date(commitment.start)
  const height = Math.max(18, (durationMinutes(commitment) / 60) * H)

  const tap = Gesture.Tap().onEnd(() => {
    runOnJS(onTap)(commitment)
  })

  return (
    <GestureDetector gesture={tap}>
      <Animated.View
        style={[styles.commitment, { left, width, top: yFor(start), height }]}
        accessibilityLabel={`${commitment.title}, fixed commitment`}
      >
        <Text style={styles.commitmentText} numberOfLines={2}>
          {commitment.title}
        </Text>
      </Animated.View>
    </GestureDetector>
  )
}

// ---------------------------------------------------------------------------

interface SessionBlockProps {
  session: Session
  days: Date[]
  dayIndex: number
  colWidth: number
  isDragging: boolean
  previewDelta: number | null
  onPickUp: (id: string | null) => void
  onPreview: (sessionId: string, start: Date) => void
  onDrop: (sessionId: string, start: Date) => void
  onDragEnd: () => void
  onTap: (item: CalendarItem) => void
}

function SessionBlock({
  session,
  days,
  dayIndex,
  colWidth,
  isDragging,
  previewDelta,
  onPickUp,
  onPreview,
  onDrop,
  onDragEnd,
  onTap,
}: SessionBlockProps) {
  const start = new Date(session.start)
  const height = Math.max(24, (session.durationMinutes / 60) * H)
  const baseLeft = TIME_GUTTER + dayIndex * colWidth
  const baseTop = yFor(start)

  const dx = useSharedValue(0)
  const dy = useSharedValue(0)
  const lifted = useSharedValue(0)

  const completed = session.status === 'COMPLETED'
  const conflicted = session.status === 'IN_CONFLICT'

  /** Translate a drag offset into a wall-clock start, snapped to the grid. */
  const resolveDrop = useCallback(
    (offsetX: number, offsetY: number): Date | null => {
      const targetDayIndex = Math.round((baseLeft + offsetX - TIME_GUTTER) / colWidth)
      const clampedDay = Math.max(0, Math.min(days.length - 1, targetDayIndex))
      const day = days[clampedDay]
      if (!day) return null

      const rawMinutes = ((baseTop + offsetY) / H) * 60
      const snapped = Math.round(rawMinutes / SNAP) * SNAP
      const clamped = Math.max(0, Math.min(HOURS * 60 - session.durationMinutes, snapped))

      const next = new Date(day)
      next.setHours(DAY_START_HOUR, 0, 0, 0)
      next.setMinutes(clamped)
      return next
    },
    [baseLeft, baseTop, colWidth, days, session.durationMinutes],
  )

  const preview = useCallback(
    (offsetX: number, offsetY: number) => {
      const next = resolveDrop(offsetX, offsetY)
      if (next) onPreview(session.id, next)
    },
    [resolveDrop, onPreview, session.id],
  )

  const commit = useCallback(
    (offsetX: number, offsetY: number) => {
      const next = resolveDrop(offsetX, offsetY)
      if (next) onDrop(session.id, next)
      onDragEnd()
    },
    [resolveDrop, onDrop, onDragEnd, session.id],
  )

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .activateAfterLongPress(motionDuration.dragActivation)
        .onStart(() => {
          lifted.value = withSpring(1, spring.snappy)
          runOnJS(haptic.select)()
          runOnJS(onPickUp)(session.id)
        })
        .onUpdate((e) => {
          dx.value = e.translationX
          dy.value = e.translationY
          runOnJS(preview)(e.translationX, e.translationY)
        })
        .onEnd((e) => {
          // The snap haptic belongs to a VALID landing, so `commit` owns it —
          // firing here too gave invalid drops both a snap and a reject buzz.
          runOnJS(commit)(e.translationX, e.translationY)
          dx.value = withSpring(0, spring.snappy)
          dy.value = withSpring(0, spring.snappy)
          lifted.value = withSpring(0, spring.snappy)
        }),
    [dx, dy, lifted, onPickUp, preview, commit, session.id],
  )

  const tap = useMemo(
    () => Gesture.Tap().onEnd(() => runOnJS(onTap)(session)),
    [onTap, session],
  )

  const composed = useMemo(() => Gesture.Exclusive(pan, tap), [pan, tap])

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: dx.value },
      { translateY: dy.value },
      { scale: 1 + lifted.value * 0.03 },
    ],
    zIndex: lifted.value > 0 ? 100 : 1,
    // Elevation is by surface lightness everywhere except here — a dragged
    // block is genuinely lifted, so it gets a real shadow.
    shadowOpacity: lifted.value * 0.45,
    shadowRadius: lifted.value * 14,
  }))

  const accent = conflicted
    ? color.state.atRisk
    : color.discipline[session.discipline]

  return (
    <GestureDetector gesture={composed}>
      <Animated.View
        style={[
          styles.session,
          {
            left: baseLeft,
            width: colWidth - 2,
            top: baseTop,
            height,
            borderLeftColor: accent,
            opacity: completed ? 0.55 : 1,
          },
          animatedStyle,
        ]}
        accessibilityLabel={`${session.title}, ${session.durationMinutes} minutes${conflicted ? ', in conflict' : ''}`}
      >
        <Text style={styles.sessionTitle} numberOfLines={2}>
          {session.title}
        </Text>
        {isDragging && previewDelta !== null ? (
          <View style={styles.deltaPill}>
            <Text
              style={[
                styles.deltaText,
                {
                  color:
                    previewDelta === 0 ? color.state.onTrack : color.state.compromise,
                },
              ]}
            >
              {formatDelta(previewDelta)}
            </Text>
          </View>
        ) : null}
      </Animated.View>
    </GestureDetector>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  dayHeader: {
    flexDirection: 'row',
    paddingBottom: space.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.border.hairline,
  },
  dayHeaderLabel: { ...type.gridLabel },
  dayHeaderDate: { ...type.subhead, color: color.text.primary, fontWeight: '700' },
  grid: { flex: 1 },
  hourRow: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  hourLabel: {
    width: TIME_GUTTER - space.xs,
    ...type.caption,
    fontSize: 10,
    textAlign: 'right',
  },
  hourLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: color.border.hairline,
  },
  commitment: {
    position: 'absolute',
    backgroundColor: alpha(color.source.WORK, 0.18),
    borderRadius: radius.block,
    paddingHorizontal: 4,
    paddingVertical: 2,
    overflow: 'hidden',
  },
  commitmentText: { ...type.gridLabel, color: color.source.WORK },
  allDay: {
    position: 'absolute',
    top: 0,
    height: 20,
    backgroundColor: alpha(color.source.PERSONAL, 0.16),
    borderRadius: radius.tag,
    paddingHorizontal: 4,
    justifyContent: 'center',
  },
  allDayText: { ...type.gridLabel, color: color.source.PERSONAL },
  session: {
    position: 'absolute',
    backgroundColor: color.bg.elevated,
    borderRadius: radius.chip,
    borderLeftWidth: 3,
    paddingHorizontal: 5,
    paddingVertical: 3,
    overflow: 'visible',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
  },
  sessionTitle: { ...type.gridBlock },
  deltaPill: {
    position: 'absolute',
    top: -22,
    alignSelf: 'center',
    backgroundColor: color.bg.base,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.border.strong,
    paddingHorizontal: space.sm,
    paddingVertical: 2,
  },
  deltaText: { ...type.gridBlock, fontVariant: ['tabular-nums'] },
})
