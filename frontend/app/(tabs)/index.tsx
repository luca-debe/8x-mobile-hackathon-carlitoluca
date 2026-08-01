import React, { useCallback, useMemo, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import Animated, {
  FadeIn,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import type { Digest, ResolutionOption } from '@/domain/contract'
import { Backdrop } from '@/components/Backdrop'
import { CoachLauncher } from '@/components/CoachLauncher'
import { ConflictSheet } from '@/components/ConflictSheet'
import { DigestBubbles } from '@/components/DigestBubbles'
import { Icon } from '@/components/Icon'
import { InsightCarousel } from '@/components/InsightCarousel'
import { NextUpCard } from '@/components/NextUpCard'
import { PlanRail } from '@/components/PlanRail'
import { Reveal } from '@/components/Reveal'
import { Toast } from '@/components/Toast'
import { UpcomingList } from '@/components/UpcomingList'
import { WeekOverview } from '@/components/WeekOverview'
import { WeekStrip } from '@/components/WeekStrip'
import { absoluteFill, alpha, color, layout, radius, space } from '@/design/tokens'
import { type } from '@/design/typography'
import { WEEKDAY_LONG, weekOf } from '@/format/dates'
import { formatClock, formatDateLine } from '@/format/time'
import {
  digests,
  insights as insightFixture,
  resolver,
  usePlanStore,
  user,
} from '@/runtime/store'
import { now as clockNow } from '@/runtime/clock'
import { haptic } from '@/design/haptics'
import { greeting } from '@/today/greeting'
import { currentWeekOf, daysToRace, deriveWeeks, planProgress } from '@/plan/derive'
import { liveInsights } from '@/today/insights'
import { selectNextUp } from '@/today/nextUp'
import { upcomingItems } from '@/today/upcoming'

const AnimatedScrollView = Animated.createAnimatedComponent(ScrollView)

/** Matches the recorded exchanges in mock/conflicts.json. */
const PLAN_ID = 'plan_berlin_marathon'

export default function TodayScreen() {
  const router = useRouter()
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

  const preferences = usePlanStore((s) => s.preferences)

  // Plan structure is derived from live sessions, so completing or moving one
  // moves the week bar and the header rail instead of leaving them frozen.
  const weeks = useMemo(
    () => deriveWeeks(sessions, goal.raceDate),
    [sessions, goal.raceDate],
  )
  const currentWeek = useMemo(() => currentWeekOf(weeks, now), [weeks, now])
  const planProgressValue = useMemo(() => planProgress(weeks, now), [weeks, now])
  const countdownDays = useMemo(() => daysToRace(goal.raceDate, now), [goal.raceDate, now])

  const days = useMemo(() => weekOf(now), [now])
  const nextUp = useMemo(
    () => selectNextUp({ now, sessions, commitments }),
    [now, sessions, commitments],
  )

  /** Everything after the hero. Optional reading, so it never repeats the hero. */
  const heroItemId =
    nextUp.kind === 'ITEM' ? nextUp.next.item.id : (nextUp.next?.item.id ?? null)
  const upcoming = useMemo(
    () => upcomingItems({ now, sessions, commitments, excludeId: heroItemId }),
    [now, sessions, commitments, heroItemId],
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

  // Story 29. The strip gives its height back to the content, and the header
  // takes over the orientation job the greeting was doing above the fold.
  const stripStyle = useAnimatedStyle(() => ({
    height: interpolate(scrollY.value, [0, 64], [layout.headerExpanded, 0], 'clamp'),
    opacity: interpolate(scrollY.value, [0, 44], [1, 0], 'clamp'),
  }))

  const headerFillStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [24, 72], [0, 1], 'clamp'),
  }))

  const headerTitleStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [70, 118], [0, 1], 'clamp'),
    transform: [{ translateY: interpolate(scrollY.value, [70, 118], [6, 0], 'clamp') }],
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

  const unreadDigests = digests.some((d) => !d.read)

  return (
    <View style={styles.root}>
      <Backdrop />

      {/* Sticky header — collapses on scroll, story 29. Transparent at rest so
          the ambient wash reads through it, opaque once content is passing
          underneath. */}
      <View style={[styles.header, { paddingTop: insets.top + 6 }]}>
        <Animated.View style={[styles.headerFill, headerFillStyle]} />

        <View style={styles.headerRow}>
          <Pressable
            style={styles.avatarHit}
            accessibilityRole="button"
            accessibilityLabel="Profile"
          >
            <View style={styles.avatar}>
              <Text style={styles.avatarLetter}>{user.firstName.charAt(0)}</Text>
            </View>
          </Pressable>

          <Animated.View style={[styles.headerTitle, headerTitleStyle]}>
            <Text style={styles.headerRace} numberOfLines={1}>
              {goal.raceName.toUpperCase()}
            </Text>
            <Text style={styles.headerWeek}>
              WEEK {currentWeek?.weekNumber ?? 1} OF {weeks.length}
            </Text>
          </Animated.View>

          <Pressable
            style={styles.iconButton}
            accessibilityRole="button"
            accessibilityLabel={unreadDigests ? 'Notifications, unread' : 'Notifications'}
          >
            <Icon name="bell" size={20} tint={color.text.secondary} />
            {unreadDigests ? <View style={styles.unreadDot} /> : null}
          </Pressable>
        </View>

        <PlanRail progress={planProgressValue} />

        <Animated.View style={[styles.strip, stripStyle]}>
          <WeekStrip
            days={days}
            today={now}
            selected={selected}
            sessions={sessions}
            onSelect={setSelected}
          />
        </Animated.View>

        <Animated.View style={[styles.headerBorder, headerFillStyle]} />
      </View>

      <AnimatedScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 48 }]}
      >
        <Reveal index={0}>
          <DigestBubbles digests={digests} onOpen={setOpenDigest} />
        </Reveal>

        <Reveal index={1} style={styles.greetingBlock}>
          <Text style={styles.dateLine}>{formatDateLine(now)}</Text>
          {/* A greeting and nothing more. SPEC.md § Copy rules. */}
          <Text style={styles.greeting}>{greeting(user.firstName, now)}</Text>
          <Text style={styles.meta} numberOfLines={1}>
            WEEK {currentWeek?.weekNumber ?? 1}/{weeks.length}
            <Text style={styles.metaSep}>{'  ·  '}</Text>
            {goal.raceName.toUpperCase()}
            <Text style={styles.metaSep}>{'  ·  '}</Text>
            <Text style={styles.metaAccent}>{countdownDays} DAYS OUT</Text>
          </Text>
        </Reveal>

        <Reveal index={2} style={styles.section}>
          <SectionLabel label="NEXT UP" />
          <NextUpCard
            state={nextUp}
            now={now}
            projectedSeconds={goal.currentProjectedTimeSeconds}
            conflictProjectedSeconds={activeConflict?.doNothing.projectedTimeSeconds ?? null}
            pendingConflict={pendingConflict}
            onPress={() => {}}
            onResolve={openConflict}
          />
        </Reveal>

        <Reveal index={3} style={styles.sectionWide}>
          <SectionLabel label="INSIGHTS" inset />
          <InsightCarousel insights={insights} />
        </Reveal>

        {upcoming.length > 0 ? (
          <Reveal index={4} style={styles.section}>
            <SectionLabel label="COMING UP" />
            <UpcomingList entries={upcoming} now={now} onPress={() => {}} />
          </Reveal>
        ) : null}

        {currentWeek ? (
          <Reveal index={5} style={styles.section}>
            <SectionLabel label="THIS WEEK" />
            <WeekOverview week={currentWeek} />
          </Reveal>
        ) : null}
      </AnimatedScrollView>

      <CoachLauncher onPress={() => router.push('/coach')} bottom={insets.bottom + 24} />

      <ConflictSheet
        conflict={activeConflict}
        currentProjectedSeconds={goal.currentProjectedTimeSeconds}
        onChoose={choose}
        onSkip={skip}
        onDismiss={() => setConflict(null)}
      />

      {openDigest ? (
        <DigestReader digest={openDigest} onClose={() => setOpenDigest(null)} />
      ) : null}

      {/* Clears the launcher orb, which occupies the bottom-right corner from
          24 to about 110. A toast landing behind it hides its own undo. */}
      <Toast
        toast={toast}
        onUndo={undo}
        onDismiss={dismissToast}
        bottomOffset={insets.bottom + 124}
      />
    </View>
  )
}

function SectionLabel({ label, inset }: { label: string; inset?: boolean }) {
  return (
    <View style={[styles.sectionHead, inset && styles.sectionHeadInset]}>
      <Text style={styles.sectionLabel}>{label}</Text>
      <View style={styles.sectionRule} />
    </View>
  )
}

function DigestReader({ digest, onClose }: { digest: Digest; onClose: () => void }) {
  const insets = useSafeAreaInsets()
  return (
    <Animated.View entering={FadeIn.duration(180)} style={styles.reader}>
      <Backdrop />
      <View style={[styles.readerBody, { paddingTop: insets.top + space.md }]}>
        <View style={styles.readerHead}>
          <Text style={styles.sectionLabel}>{digest.label.toUpperCase()}</Text>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close"
            style={styles.iconButton}
          >
            <Icon name="close" size={20} tint={color.text.secondary} />
          </Pressable>
        </View>
        <View style={styles.readerRule} />
        <Text style={styles.readerHeadline}>{digest.headline}</Text>
        <Text style={styles.readerText}>{digest.body}</Text>
        <Text style={styles.readerStamp}>
          FILED {formatClock(new Date(digest.createdAt))} ·{' '}
          {formatDateLine(new Date(digest.createdAt))}
        </Text>
      </View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.bg.base },

  header: { zIndex: 10 },
  headerFill: {
    ...absoluteFill,
    backgroundColor: color.bg.base,
    pointerEvents: 'none',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.gutter - 4,
    height: layout.headerCollapsed,
  },
  /* The disc reads at 34pt; the tap target is a full 44. Story 77. */
  avatarHit: {
    width: layout.minTapTarget,
    height: layout.minTapTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.bg.surface,
    borderWidth: 1,
    borderColor: color.border.strong,
  },
  avatarLetter: {
    ...type.serifCard,
    fontSize: 19,
    lineHeight: 24,
    color: color.text.primary,
  },
  headerTitle: { flex: 1, alignItems: 'center', gap: 1, pointerEvents: 'none' },
  headerRace: { ...type.caption, color: color.text.secondary, fontSize: 10 },
  headerWeek: { ...type.micro, color: color.text.tertiary, fontSize: 9 },
  iconButton: {
    width: layout.minTapTarget,
    height: layout.minTapTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadDot: {
    position: 'absolute',
    top: 11,
    right: 12,
    width: 7,
    height: 7,
    borderRadius: radius.pill,
    backgroundColor: color.accent.goal,
    borderWidth: 1.5,
    borderColor: color.bg.base,
  },
  strip: { overflow: 'hidden', justifyContent: 'center' },
  headerBorder: {
    height: 1,
    backgroundColor: color.border.hairline,
  },

  scroll: { gap: 28, paddingTop: space.sm },

  greetingBlock: { paddingHorizontal: space.gutter, gap: space.sm },
  dateLine: { ...type.caption },
  greeting: { ...type.serifHero },
  meta: { ...type.micro, color: color.text.tertiary, marginTop: 2 },
  metaSep: { ...type.micro, color: alpha(color.text.primary, 0.18) },
  metaAccent: { ...type.micro, color: color.accent.goal },

  section: { paddingHorizontal: space.gutter, gap: space.md },
  sectionWide: { gap: space.md },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  sectionHeadInset: { paddingHorizontal: space.gutter },
  sectionLabel: { ...type.caption },
  /** A hairline running to the edge, so the label reads as a rule, not a title. */
  sectionRule: {
    flex: 1,
    height: 1,
    backgroundColor: color.border.faint,
  },

  reader: { ...absoluteFill, zIndex: 50 },
  readerBody: {
    flex: 1,
    paddingHorizontal: space.gutter,
    gap: space.lg,
  },
  readerHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  readerRule: { height: 1, backgroundColor: color.border.faint },
  readerHeadline: { ...type.serifTitle },
  readerText: {
    ...type.body,
    color: color.text.secondary,
    lineHeight: 25,
  },
  readerStamp: { ...type.micro, color: color.text.tertiary, marginTop: space.sm },
})
