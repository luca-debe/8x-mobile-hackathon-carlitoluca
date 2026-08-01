import React, { useCallback, useMemo, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { CalendarItem } from '@/domain/contract'
import { Toast } from '@/components/Toast'
import { WeekGrid, type WeekFilter } from '@/components/WeekGrid'
import { haptic } from '@/design/haptics'
import { color, radius, space } from '@/design/tokens'
import { type } from '@/design/typography'
import { weekOf } from '@/format/dates'
import { formatGoalTime } from '@/format/time'
import { evaluateSlot } from '@/plan/constraints'
import { estimateDelta } from '@/plan/projection'
import { usePlanStore, user } from '@/runtime/store'
import { now as clockNow } from '@/runtime/clock'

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

  const sessions = usePlanStore((s) => s.sessions)
  const commitments = usePlanStore((s) => s.commitments)
  const goal = usePlanStore((s) => s.goal)
  const toast = usePlanStore((s) => s.toast)
  const moveSession = usePlanStore((s) => s.moveSession)
  const markComplete = usePlanStore((s) => s.markComplete)
  const undo = usePlanStore((s) => s.undo)
  const dismissToast = usePlanStore((s) => s.dismissToast)

  // Weeks 12 and 13 both live in the fixture; show the one with the conflict.
  const days = useMemo(() => {
    const conflicted = sessions.find((s) => s.status === 'IN_CONFLICT')
    return weekOf(conflicted ? new Date(conflicted.start) : now)
  }, [sessions, now])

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
        preferences: user.preferences,
      })
      setPreviewDelta(estimateDelta(session, evaluation))
    },
    [sessions, commitments],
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
        preferences: user.preferences,
      })
      if (!evaluation.valid) {
        // Never silently accept a broken plan. Story 41.
        haptic.reject()
        return
      }
      haptic.snap()
      moveSession(sessionId, start)
    },
    [sessions, commitments, moveSession],
  )

  return (
    <View style={[styles.root, { paddingTop: insets.top + space.sm }]}>
      <View style={styles.header}>
        <View>
          <Text style={styles.eyebrow}>PROJECTED FINISH</Text>
          <Text style={styles.projection}>
            {formatGoalTime(goal.currentProjectedTimeSeconds)}
            <Text style={styles.target}>
              {'   target '}
              {formatGoalTime(goal.targetTimeSeconds)}
            </Text>
          </Text>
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
            {detail.kind === 'SESSION' && detail.status !== 'COMPLETED' ? (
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
  header: { paddingHorizontal: space.gutter, paddingBottom: space.md },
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
