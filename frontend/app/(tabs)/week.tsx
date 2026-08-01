import React, { useCallback, useMemo, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { CalendarItem, ResolutionOption } from '@/domain/contract'
import { ConflictSheet } from '@/components/ConflictSheet'
import { Toast } from '@/components/Toast'
import { WeekGrid, type WeekFilter } from '@/components/WeekGrid'
import { haptic } from '@/design/haptics'
import { color, radius, space } from '@/design/tokens'
import { type } from '@/design/typography'
import { sameDay, weekOf } from '@/format/dates'
import { formatGoalTime } from '@/format/time'
import { evaluateSlot } from '@/plan/constraints'
import { estimateDelta } from '@/plan/projection'
import { resolver, usePlanStore } from '@/runtime/store'
import { now as clockNow } from '@/runtime/clock'

/** Matches the recorded exchanges in mock/conflicts.json. */
const PLAN_ID = 'plan_berlin_marathon'

const FILTERS: { key: WeekFilter; label: string }[] = [
  { key: 'ALL', label: 'Everything' },
  { key: 'TRAINING', label: 'Training' },
  { key: 'WORK', label: 'Work' },
]

export default function WeekScreen() {
  const insets = useSafeAreaInsets()
  const now = useMemo(() => clockNow(), [])
  const [filter, setFilter] = useState<WeekFilter>('ALL')
  const [previewDelta, setPreviewDelta] = useState<number | null>(null)
  const [detail, setDetail] = useState<CalendarItem | null>(null)
  /**
   * The visible week is held in state, not derived from wherever a conflict
   * happens to be. Deriving it meant the view silently jumped back a week the
   * moment the last conflict was resolved, with no way to navigate back.
   *
   * It opens on the earliest conflict because that is what the user came here
   * for; after that it only moves when they move it.
   */
  const [anchor, setAnchor] = useState<Date>(() => {
    const earliestConflict = usePlanStore
      .getState()
      .sessions.filter((s) => s.status === 'IN_CONFLICT')
      .map((s) => new Date(s.start))
      .sort((a, b) => a.getTime() - b.getTime())[0]
    return earliestConflict ?? clockNow()
  })

  const sessions = usePlanStore((s) => s.sessions)
  const activeConflict = usePlanStore((s) => s.activeConflict)
  const setConflict = usePlanStore((s) => s.setConflict)
  const applyOption = usePlanStore((s) => s.applyOption)
  const skipSession = usePlanStore((s) => s.skipSession)
  const commitments = usePlanStore((s) => s.commitments)
  const goal = usePlanStore((s) => s.goal)
  const preferences = usePlanStore((s) => s.preferences)
  const toast = usePlanStore((s) => s.toast)
  const moveSession = usePlanStore((s) => s.moveSession)
  const markComplete = usePlanStore((s) => s.markComplete)
  const undo = usePlanStore((s) => s.undo)
  const dismissToast = usePlanStore((s) => s.dismissToast)

  const days = useMemo(() => weekOf(anchor), [anchor])

  const shiftWeek = useCallback((weeks: number) => {
    haptic.select()
    setAnchor((current) => {
      const next = new Date(current)
      next.setDate(next.getDate() + weeks * 7)
      return next
    })
  }, [])

  const weekLabel = useMemo(() => {
    const first = days[0]!
    const last = days[6]!
    const month = (d: Date) =>
      d.toLocaleDateString('en-GB', { month: 'short' })
    return first.getMonth() === last.getMonth()
      ? `${first.getDate()}–${last.getDate()} ${month(first)}`
      : `${first.getDate()} ${month(first)} – ${last.getDate()} ${month(last)}`
  }, [days])

  const showsToday = useMemo(() => days.some((d) => sameDay(d, now)), [days, now])

  /**
   * Any conflicted session can be resolved from here, which is what makes the
   * dead-end and free-move scenarios reachable at all — the Today card only
   * ever surfaces one.
   */
  const openConflict = useCallback(
    async (sessionId: string) => {
      const session = sessions.find((s) => s.id === sessionId)
      if (!session) return
      const start = new Date(session.start).getTime()
      const end = new Date(session.end).getTime()
      const collidesWith = commitments
        .filter((c) => {
          const cs = new Date(c.start).getTime()
          const ce = new Date(c.end).getTime()
          return start < ce && cs < end
        })
        .map((c) => c.id)

      const result = await resolver.resolve({
        planId: PLAN_ID,
        disruption: { type: 'OVERLAP', sessionId, collidesWith },
        context: { calendar: commitments, preferences },
      })
      if (result.response) {
        setDetail(null)
        setConflict(result.response)
      }
    },
    [sessions, commitments, preferences, setConflict],
  )

  /**
   * Live cost preview during a drag. Runs the same local constraint evaluation
   * the backend uses authoritatively, so the number the user sees mid-gesture
   * is the number they get on drop.
   */
  const preview = useCallback(
    (sessionId: string, start: Date) => {
      const session = sessions.find((s) => s.id === sessionId)
      if (!session) return
      const evaluation = evaluateSlot({
        session,
        proposedStart: start,
        commitments,
        otherSessions: sessions,
        preferences,
      })
      setPreviewDelta(estimateDelta(session, evaluation))
    },
    [sessions, commitments, preferences],
  )

  const drop = useCallback(
    (sessionId: string, start: Date) => {
      const session = sessions.find((s) => s.id === sessionId)
      if (!session) return
      const evaluation = evaluateSlot({
        session,
        proposedStart: start,
        commitments,
        otherSessions: sessions,
        preferences,
      })
      if (!evaluation.valid) {
        // Never silently accept a broken plan. Story 41.
        haptic.reject()
        return
      }
      haptic.snap()
      moveSession(sessionId, start)
    },
    [sessions, commitments, preferences, moveSession],
  )

  return (
    <View style={[styles.root, { paddingTop: insets.top + space.sm }]}>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>PROJECTED FINISH</Text>
        <Text style={styles.projection}>
          {formatGoalTime(goal.currentProjectedTimeSeconds)}
          <Text style={styles.target}>
            {'   target '}
            {formatGoalTime(goal.targetTimeSeconds)}
          </Text>
        </Text>

        <View style={styles.weekNav}>
          <Pressable
            onPress={() => shiftWeek(-1)}
            accessibilityRole="button"
            accessibilityLabel="Previous week"
            hitSlop={12}
            style={styles.navButton}
          >
            <Text style={styles.navGlyph}>‹</Text>
          </Pressable>

          <Text style={styles.weekLabel}>{weekLabel}</Text>

          <Pressable
            onPress={() => shiftWeek(1)}
            accessibilityRole="button"
            accessibilityLabel="Next week"
            hitSlop={12}
            style={styles.navButton}
          >
            <Text style={styles.navGlyph}>›</Text>
          </Pressable>

          {showsToday ? null : (
            <Pressable
              onPress={() => {
                haptic.select()
                setAnchor(now)
              }}
              accessibilityRole="button"
              style={styles.todayButton}
            >
              <Text style={styles.todayLabel}>Today</Text>
            </Pressable>
          )}
        </View>
      </View>

      <View style={styles.filters}>
        {FILTERS.map((f) => (
          <Pressable
            key={f.key}
            onPress={() => {
              haptic.select()
              setFilter(f.key)
            }}
            accessibilityRole="button"
            accessibilityState={{ selected: filter === f.key }}
            style={[styles.filter, filter === f.key && styles.filterActive]}
          >
            <Text
              style={[styles.filterLabel, filter === f.key && styles.filterLabelActive]}
            >
              {f.label}
            </Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.hint}>Long-press a session to move it.</Text>

      <WeekGrid
        days={days}
        sessions={sessions}
        commitments={commitments}
        filter={filter}
        previewDelta={previewDelta}
        onPreview={preview}
        onDrop={drop}
        onDragEnd={() => setPreviewDelta(null)}
        onTapItem={setDetail}
      />

      {detail ? (
        <View style={[styles.detail, { paddingBottom: insets.bottom + space.xl }]}>
          <Text style={styles.detailTitle}>{detail.title}</Text>
          <Text style={styles.detailMeta}>
            {detail.kind === 'SESSION'
              ? `${detail.sessionType} · ${detail.durationMinutes}m · load ${detail.load}`
              : `Fixed · ${detail.source.toLowerCase()}`}
          </Text>
          {detail.kind === 'SESSION' && detail.description ? (
            <Text style={styles.detailBody}>{detail.description}</Text>
          ) : null}

          <View style={styles.detailActions}>
            {detail.kind === 'SESSION' && detail.status === 'IN_CONFLICT' ? (
              <Pressable
                onPress={() => openConflict(detail.id)}
                accessibilityRole="button"
                style={styles.resolveButton}
              >
                <Text style={styles.resolveLabel}>Resolve</Text>
              </Pressable>
            ) : null}
            {detail.kind === 'SESSION' && detail.status === 'PLANNED' ? (
              <Pressable
                onPress={() => {
                  haptic.success()
                  markComplete(detail.id)
                  setDetail(null)
                }}
                accessibilityRole="button"
                style={styles.primaryButton}
              >
                <Text style={styles.primaryLabel}>Mark complete</Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={() => setDetail(null)}
              accessibilityRole="button"
              style={styles.secondaryButton}
            >
              <Text style={styles.secondaryLabel}>Close</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      <ConflictSheet
        conflict={activeConflict}
        currentProjectedSeconds={goal.currentProjectedTimeSeconds}
        onChoose={(option: ResolutionOption) => applyOption(option)}
        onSkip={() => activeConflict && skipSession(activeConflict.sessionId)}
        onDismiss={() => setConflict(null)}
      />

      <Toast
        toast={toast}
        onUndo={undo}
        onDismiss={dismissToast}
        bottomOffset={insets.bottom + 76}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.bg.base },
  header: { paddingHorizontal: space.gutter, paddingBottom: space.md, gap: space.sm },
  weekNav: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    marginTop: space.xs,
  },
  navButton: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: color.bg.surface,
  },
  navGlyph: { ...type.headline, color: color.text.secondary, lineHeight: 20 },
  weekLabel: { ...type.headline, minWidth: 118, textAlign: 'center' },
  todayButton: {
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.border.strong,
  },
  todayLabel: { ...type.subhead, color: color.text.secondary },
  resolveButton: {
    flex: 1,
    backgroundColor: color.state.atRisk,
    borderRadius: radius.pill,
    paddingVertical: space.md,
    alignItems: 'center',
  },
  resolveLabel: { ...type.headline, color: color.text.primary },
  eyebrow: { ...type.caption },
  projection: { ...type.title1, fontVariant: ['tabular-nums'] },
  target: { ...type.subhead, color: color.text.tertiary },
  filters: {
    flexDirection: 'row',
    gap: space.sm,
    paddingHorizontal: space.gutter,
    paddingBottom: space.sm,
  },
  filter: {
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.border.hairline,
  },
  filterActive: { backgroundColor: color.text.primary, borderColor: color.text.primary },
  filterLabel: { ...type.subhead, color: color.text.secondary },
  filterLabelActive: { color: color.text.inverse, fontWeight: '600' },
  hint: {
    ...type.caption,
    letterSpacing: 0,
    textTransform: 'none',
    paddingHorizontal: space.gutter,
    paddingBottom: space.sm,
  },
  detail: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: color.bg.surface,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    padding: space.xl,
    gap: space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: color.border.strong,
  },
  detailTitle: { ...type.title2 },
  detailMeta: { ...type.subhead, color: color.text.secondary },
  detailBody: { ...type.callout, color: color.text.tertiary },
  detailActions: { flexDirection: 'row', gap: space.md, marginTop: space.md },
  primaryButton: {
    flex: 1,
    backgroundColor: color.text.primary,
    borderRadius: radius.pill,
    paddingVertical: space.md,
    alignItems: 'center',
  },
  primaryLabel: { ...type.headline, color: color.text.inverse },
  secondaryButton: {
    paddingHorizontal: space.xl,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.border.strong,
    justifyContent: 'center',
  },
  secondaryLabel: { ...type.headline, color: color.text.secondary },
})
