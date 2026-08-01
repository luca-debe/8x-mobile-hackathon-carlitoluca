import React, { useCallback, useMemo, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import Animated, {
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { Digest, ResolutionOption } from '@/domain/contract'
import { CoachSheet } from '@/components/CoachSheet'
import { ConflictSheet } from '@/components/ConflictSheet'
import { DigestBubbles } from '@/components/DigestBubbles'
import { GoalRing } from '@/components/GoalRing'
import { InsightCarousel } from '@/components/InsightCarousel'
import { NextUpCard } from '@/components/NextUpCard'
import { Toast } from '@/components/Toast'
import { WeekOverview } from '@/components/WeekOverview'
import { WeekStrip } from '@/components/WeekStrip'
import { absoluteFill, color, layout, radius, space } from '@/design/tokens'
import { type } from '@/design/typography'
import { WEEKDAY_LONG, weekOf } from '@/format/dates'
import { formatClock, formatDateLine } from '@/format/time'
import {
  coach,
  digests,
  insights as insightFixture,
  resolver,
  usePlanStore,
  user,
} from '@/runtime/store'
import { now as clockNow } from '@/runtime/clock'
import { useCoachTurn } from '@/coach/useCoachTurn'
import { haptic } from '@/design/haptics'
import { greeting } from '@/today/greeting'
import { currentWeekOf, deriveWeeks, planProgress } from '@/plan/derive'
import { liveInsights } from '@/today/insights'
import { selectNextUp } from '@/today/nextUp'

const AnimatedScrollView = Animated.createAnimatedComponent(ScrollView)

/** Matches the recorded exchanges in mock/conflicts.json. */
const PLAN_ID = 'plan_berlin_marathon'

export default function TodayScreen() {
  const insets = useSafeAreaInsets()
  const now = useMemo(() => clockNow(), [])

  const sessions = usePlanStore((s) => s.sessions)
  const commitments = usePlanStore((s) => s.commitments)
  const goal = usePlanStore((s) => s.goal)
  const activeConflict = usePlanStore((s) => s.activeConflict)
  const toast = usePlanStore((s) => s.toast)
  const setConflict = usePlanStore((s) => s.setConflict)
  const applyOption = usePlanStore((s) => s.applyOption)
  const skipSession = usePlanStore((s) => s.skipSession)
  const undo = usePlanStore((s) => s.undo)
  const dismissToast = usePlanStore((s) => s.dismissToast)

  const [selected, setSelected] = useState(now)
  const [openDigest, setOpenDigest] = useState<Digest | null>(null)
  const [coachOpen, setCoachOpen] = useState(false)

  /**
   * The coach turn lives here rather than inside the sheet so a turn in flight
   * survives the sheet being dismissed and reopened.
   */
  const turn = useCoachTurn({ coach, today: now })

  const preferences = usePlanStore((s) => s.preferences)

  // Plan structure is derived from live sessions, so completing or moving one
  // moves the week bar and the header ring instead of leaving them frozen.
  const weeks = useMemo(
    () => deriveWeeks(sessions, goal.raceDate),
    [sessions, goal.raceDate],
  )
  const currentWeek = useMemo(() => currentWeekOf(weeks, now), [weeks, now])
  const planProgressValue = useMemo(() => planProgress(weeks, now), [weeks, now])

  const days = useMemo(() => weekOf(now), [now])
  const nextUp = useMemo(
    () => selectNextUp({ now, sessions, commitments }),
    [now, sessions, commitments],
  )

  // The projected-finish card must never render a stale number.
  const insights = useMemo(
    () => liveInsights(insightFixture, goal, weeks, sessions, now),
    [goal, weeks, sessions, now],
  )

  // The first conflicted session drives the Next Up card's conflicted variant.
  const conflictedSession = useMemo(
    () => sessions.find((s) => s.status === 'IN_CONFLICT'),
    [sessions],
  )

  /** Commitments the conflicted session actually overlaps. */
  const collidingCommitmentIds = useMemo(() => {
    if (!conflictedSession) return []
    const start = new Date(conflictedSession.start).getTime()
    const end = new Date(conflictedSession.end).getTime()
    return commitments
      .filter((c) => {
        const cStart = new Date(c.start).getTime()
        const cEnd = new Date(c.end).getTime()
        return start < cEnd && cStart < end
      })
      .map((c) => c.id)
  }, [conflictedSession, commitments])

  /**
   * A conflict that is not itself the next item still has to surface, but on
   * the Next Up card rather than in a second one — the screen answers exactly
   * one question.
   */
  const pendingConflict = useMemo(() => {
    if (!conflictedSession || nextUp.kind === 'ITEM') return null
    const start = new Date(conflictedSession.start)
    return {
      title: conflictedSession.title,
      when: `${WEEKDAY_LONG[start.getDay()]} ${formatClock(start)}`,
    }
  }, [conflictedSession, nextUp.kind])

  const scrollY = useSharedValue(0)
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y
  })

  const stripStyle = useAnimatedStyle(() => ({
    height: interpolate(
      scrollY.value,
      [0, 60],
      [layout.headerExpanded, 0],
      'clamp',
    ),
    opacity: interpolate(scrollY.value, [0, 40], [1, 0], 'clamp'),
  }))

  const headerBorderStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [40, 70], [0, 1], 'clamp'),
  }))

  const openConflict = useCallback(async () => {
    const sessionId = conflictedSession?.id
    if (!sessionId) return
    const result = await resolver.resolve({
      planId: PLAN_ID,
      disruption: {
        type: 'OVERLAP',
        sessionId,
        collidesWith: collidingCommitmentIds,
      },
      context: { calendar: commitments, preferences },
    })
    if (result.response) setConflict(result.response)
  }, [conflictedSession, collidingCommitmentIds, commitments, preferences, setConflict])

  const choose = useCallback(
    (option: ResolutionOption) => applyOption(option),
    [applyOption],
  )

  const skip = useCallback(() => {
    if (activeConflict) skipSession(activeConflict.sessionId)
  }, [activeConflict, skipSession])



  return (
    <View style={styles.root}>
      {/* Sticky header — collapses on scroll, story 29 */}
      <View style={[styles.header, { paddingTop: insets.top + space.sm }]}>
        <View style={styles.headerRow}>
          <Pressable style={styles.iconButton} accessibilityLabel="Profile">
            <Text style={styles.icon}>◔</Text>
          </Pressable>
          <Pressable style={styles.iconButton} accessibilityLabel="Notifications">
            <Text style={styles.icon}>◍</Text>
          </Pressable>

          <Pressable
            style={styles.headerCentre}
            accessibilityRole="button"
            accessibilityLabel={`Week ${currentWeek?.weekNumber ?? 1} of ${weeks.length}`}
          >
            <GoalRing progress={planProgressValue} size={26} />
            <Text style={styles.headerTitle}>
              Week {currentWeek?.weekNumber ?? 1}/{weeks.length}
            </Text>
          </Pressable>

          <View style={styles.iconButton} />
        </View>

        <Animated.View style={[styles.strip, stripStyle]}>
          <WeekStrip
            days={days}
            today={now}
            selected={selected}
            sessions={sessions}
            onSelect={setSelected}
          />
        </Animated.View>

        <Animated.View style={[styles.headerBorder, headerBorderStyle]} />
      </View>

      <AnimatedScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scroll,
          { paddingBottom: insets.bottom + 120 },
        ]}
      >
        <DigestBubbles digests={digests} onOpen={setOpenDigest} />

        <View style={styles.greetingBlock}>
          <Text style={styles.dateLine}>{formatDateLine(now)}</Text>
          {/* A greeting and nothing more. SPEC.md § Copy rules. */}
          <Text style={styles.greeting}>{greeting(user.firstName, now)}</Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionLabel}>NEXT UP</Text>
          <NextUpCard
            state={nextUp}
            now={now}
            projectedSeconds={goal.currentProjectedTimeSeconds}
            conflictProjectedSeconds={activeConflict?.doNothing.projectedTimeSeconds ?? null}
            pendingConflict={pendingConflict}
            onPress={() => {}}
            onResolve={openConflict}
          />
        </View>

        <View style={styles.sectionWide}>
          <Text style={[styles.sectionLabel, styles.sectionLabelInset]}>
            MY INSIGHTS
          </Text>
          <InsightCarousel insights={insights} />
        </View>

        {currentWeek ? (
          <View style={styles.section}>
            <WeekOverview week={currentWeek} />
          </View>
        ) : null}
      </AnimatedScrollView>

      {/* The athlete's own way in. The conflict sheet handles what the app
          noticed; this handles what only the athlete knows. Deliberately not a
          tab: it is an interruption of the day, not a place. */}
      <Pressable
        style={[styles.coachFab, { bottom: insets.bottom + 84 }]}
        accessibilityRole="button"
        accessibilityLabel="Tell the coach how it went"
        onPress={() => {
          haptic.select()
          setCoachOpen(true)
        }}
      >
        <Text style={styles.coachFabGlyph}>◉</Text>
      </Pressable>

      <ConflictSheet
        conflict={activeConflict}
        currentProjectedSeconds={goal.currentProjectedTimeSeconds}
        onChoose={choose}
        onSkip={skip}
        onDismiss={() => setConflict(null)}
      />

      {coachOpen ? (
        <CoachSheet
          turn={turn}
          voiceEnabled={preferences.voiceEnabled}
          resolveTitle={(id) => sessions.find((s) => s.id === id)?.title ?? null}
          onClose={() => setCoachOpen(false)}
        />
      ) : null}

      {openDigest ? (
        <DigestReader digest={openDigest} onClose={() => setOpenDigest(null)} />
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

function DigestReader({ digest, onClose }: { digest: Digest; onClose: () => void }) {
  const insets = useSafeAreaInsets()
  return (
    <View style={[styles.reader, { paddingTop: insets.top + space.xxl }]}>
      <Text style={styles.sectionLabel}>{digest.label.toUpperCase()}</Text>
      <Text style={styles.readerHeadline}>{digest.headline}</Text>
      <Text style={styles.readerBody}>{digest.body}</Text>
      <Pressable onPress={onClose} accessibilityRole="button" style={styles.readerClose}>
        <Text style={styles.readerCloseLabel}>Close</Text>
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.bg.base },
  header: {
    backgroundColor: color.bg.base,
    zIndex: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.gutter,
    gap: space.md,
    height: layout.headerCollapsed,
  },
  headerCentre: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  headerTitle: { ...type.title2 },
  iconButton: {
    width: layout.minTapTarget,
    height: layout.minTapTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: { fontSize: 20, color: color.text.secondary },
  strip: { overflow: 'hidden', justifyContent: 'center' },
  headerBorder: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: color.border.hairline,
  },
  scroll: { gap: space.section, paddingTop: space.md },
  greetingBlock: { paddingHorizontal: space.gutter, gap: space.xs },
  dateLine: { ...type.caption },
  greeting: { ...type.title1 },
  section: { paddingHorizontal: space.gutter, gap: space.md },
  sectionWide: { gap: space.md },
  sectionLabel: { ...type.caption },
  sectionLabelInset: { paddingHorizontal: space.gutter },
  reader: {
    ...absoluteFill,
    backgroundColor: color.bg.base,
    paddingHorizontal: space.gutter,
    gap: space.lg,
  },
  readerHeadline: { ...type.title1 },
  readerBody: { ...type.body, color: color.text.secondary },
  readerClose: {
    alignSelf: 'flex-start',
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.border.strong,
    paddingHorizontal: space.xl,
    paddingVertical: space.md,
  },
  readerCloseLabel: { ...type.headline },
  coachFab: {
    position: 'absolute',
    right: space.gutter,
    width: 56,
    height: 56,
    borderRadius: radius.pill,
    backgroundColor: color.accent.goal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  coachFabGlyph: { fontSize: 22, color: color.text.inverse },
})
