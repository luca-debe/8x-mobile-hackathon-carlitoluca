import React from 'react'
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import Animated, { FadeInDown } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { ResolutionOption, ResolveResponse } from '@/domain/contract'
import { haptic } from '@/design/haptics'
import { duration } from '@/design/motion'
import { absoluteFill, alpha, color, radius, scrim, space } from '@/design/tokens'
import { type } from '@/design/typography'
import { formatDelta, formatDuration, formatGoalTime } from '@/format/time'
import { RollingTime } from './RollingTime'

interface Props {
  conflict: ResolveResponse | null
  currentProjectedSeconds: number
  onChoose: (option: ResolutionOption) => void
  onSkip: () => void
  onDismiss: () => void
}

/**
 * The core mechanic: a conflict as a priced decision, not a nag.
 *
 * Options stagger in first; the do-nothing cost lands last, so the user reads
 * the escape routes before the price of standing still.
 * SPEC.md § Signature interactions, stories 46-51.
 */
export function ConflictSheet({
  conflict,
  currentProjectedSeconds,
  onChoose,
  onSkip,
  onDismiss,
}: Props) {
  const insets = useSafeAreaInsets()
  if (!conflict) return null

  const deadEnd = conflict.options.length === 0

  return (
    <Modal
      visible
      transparent
      animationType="slide"
      onRequestClose={onDismiss}
      statusBarTranslucent
    >
      <Pressable style={styles.scrim} onPress={onDismiss} accessibilityLabel="Dismiss" />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + space.xl }]}>
        <View style={styles.grabber} />

        <Text style={styles.eyebrow}>CONFLICT</Text>
        <Text style={styles.title}>{titleFor(conflict)}</Text>

        <View style={styles.projectionRow}>
          <Text style={styles.projectionLabel}>Projected finish</Text>
          <RollingTime seconds={currentProjectedSeconds} style={styles.projectionValue} />
        </View>

        {/* One scroll region for options, the do-nothing cost, and the brief.
            A separately-bounded options list clipped the do-nothing row below
            the fold, which is the one thing story 48 says must be as prominent
            as the alternatives. */}
        <ScrollView
          contentContainerStyle={styles.optionList}
          showsVerticalScrollIndicator={false}
        >
          {deadEnd ? (
            <DeadEnd conflict={conflict} />
          ) : (
            conflict.options.map((option, i) => (
              <Animated.View
                key={option.id}
                entering={FadeInDown.delay(i * duration.optionStagger).springify()}
              >
                <OptionRow
                  option={option}
                  onChoose={() => {
                    haptic.commit()
                    onChoose(option)
                  }}
                />
              </Animated.View>
            ))
          )}

          <Animated.View
            entering={FadeInDown.delay(
              (conflict.options.length + 1) * duration.optionStagger,
            ).springify()}
          >
            <DoNothingRow conflict={conflict} onSkip={onSkip} />
          </Animated.View>

          {conflict.voice.script ? (
            <View style={styles.voiceBlock}>
              <Text style={styles.eyebrow}>BRIEF</Text>
              <Text style={styles.voiceScript}>{conflict.voice.script}</Text>
              {/* Play control appears only when synthesis actually produced audio.
                  Every path works with audioUrl null. SPEC.md § Further Notes. */}
              {conflict.voice.audioUrl ? (
                <Pressable style={styles.playButton} accessibilityRole="button">
                  <Text style={styles.playLabel}>▶ Play</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </ScrollView>
      </View>
    </Modal>
  )
}

function titleFor(conflict: ResolveResponse): string {
  switch (conflict.reason) {
    case 'OVERLAP':
      return 'This session collides with a commitment.'
    case 'INSUFFICIENT_RECOVERY':
      return 'This session is too close to another hard effort.'
    case 'TRAVEL':
      return 'You are away when this session is scheduled.'
    case 'NO_WINDOW':
      return 'No valid slot remains this week.'
  }
}

function OptionRow({
  option,
  onChoose,
}: {
  option: ResolutionOption
  onChoose: () => void
}) {
  const free = option.deltaSeconds === 0
  const deltaColor = free
    ? color.state.onTrack
    : option.deltaSeconds < 0
      ? color.state.onTrack
      : color.state.compromise

  return (
    <Pressable
      onPress={onChoose}
      accessibilityRole="button"
      accessibilityLabel={`${option.label}, projected ${formatGoalTime(option.projectedTimeSeconds)}, ${formatDelta(option.deltaSeconds)}${option.recommended ? ', recommended' : ''}`}
      style={[styles.option, option.recommended && styles.optionRecommended]}
    >
      <View style={styles.optionHead}>
        <View style={styles.optionSlot}>
          <Text style={styles.optionLabel}>{option.label}</Text>
          <Text style={styles.optionDuration}>
            {formatDuration(option.durationMinutes)}
            {option.fidelity < 1 ? ` · ${Math.round(option.fidelity * 100)}% session` : ''}
          </Text>
        </View>
        <View style={styles.optionNumbers}>
          <Text style={styles.optionProjection}>
            {formatGoalTime(option.projectedTimeSeconds)}
          </Text>
          <Text style={[styles.optionDelta, { color: deltaColor }]}>
            {formatDelta(option.deltaSeconds)}
          </Text>
        </View>
      </View>

      {option.tradeoff ? <Text style={styles.tradeoff}>{option.tradeoff}</Text> : null}

      {option.recommended ? (
        <View style={styles.recommendedTag}>
          <Text style={styles.recommendedText}>RECOMMENDED</Text>
        </View>
      ) : null}
    </Pressable>
  )
}

function DoNothingRow({
  conflict,
  onSkip,
}: {
  conflict: ResolveResponse
  onSkip: () => void
}) {
  const { doNothing } = conflict
  const noMargin = doNothing.skipBudgetRemaining <= 0

  return (
    <Pressable
      onPress={() => {
        haptic.commit()
        onSkip()
      }}
      accessibilityRole="button"
      accessibilityLabel={`Skip the session. Projected ${formatGoalTime(doNothing.projectedTimeSeconds)}, ${formatDelta(doNothing.deltaSeconds)}. ${doNothing.skipBudgetRemaining} skips remaining.`}
      style={[styles.option, styles.optionSkip]}
    >
      <View style={styles.optionHead}>
        <View style={styles.optionSlot}>
          <Text style={styles.optionLabel}>Skip it</Text>
          <Text style={styles.optionDuration}>
            {noMargin
              ? 'No margin left against your target'
              : `${doNothing.skipBudgetRemaining} skip${doNothing.skipBudgetRemaining === 1 ? '' : 's'} remaining`}
          </Text>
        </View>
        <View style={styles.optionNumbers}>
          <Text style={[styles.optionProjection, { color: color.state.atRisk }]}>
            {formatGoalTime(doNothing.projectedTimeSeconds)}
          </Text>
          <Text style={[styles.optionDelta, { color: color.state.atRisk }]}>
            {formatDelta(doNothing.deltaSeconds)}
          </Text>
        </View>
      </View>
    </Pressable>
  )
}

function DeadEnd({ conflict }: { conflict: ResolveResponse }) {
  return (
    <View style={styles.deadEnd}>
      <Text style={styles.deadEndText}>
        No option preserves your target this week.
      </Text>
      {conflict.revisedTargetSeconds ? (
        <Text style={styles.deadEndRevised}>
          {formatGoalTime(conflict.revisedTargetSeconds)} is still reachable.
        </Text>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  scrim: {
    ...absoluteFill,
    backgroundColor: scrim,
  },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    maxHeight: '88%',
    backgroundColor: color.bg.surface,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    paddingHorizontal: space.gutter,
    paddingTop: space.md,
    gap: space.md,
  },
  grabber: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: radius.pill,
    backgroundColor: color.border.strong,
    marginBottom: space.sm,
  },
  eyebrow: {
    ...type.caption,
  },
  title: {
    ...type.title2,
  },
  projectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: color.border.hairline,
  },
  projectionLabel: {
    ...type.callout,
    color: color.text.secondary,
  },
  projectionValue: {
    ...type.title2,
    fontVariant: ['tabular-nums'],
  },
  optionList: {
    gap: space.md,
    paddingBottom: space.xl,
  },
  option: {
    backgroundColor: color.bg.elevated,
    borderRadius: radius.inner,
    padding: space.lg,
    gap: space.sm,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  optionRecommended: {
    borderColor: color.accent.goal,
  },
  optionSkip: {
    backgroundColor: 'transparent',
    borderColor: color.border.hairline,
  },
  optionHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: space.md,
  },
  optionSlot: {
    flex: 1,
    gap: 2,
  },
  optionLabel: {
    ...type.headline,
  },
  optionDuration: {
    ...type.subhead,
    color: color.text.tertiary,
  },
  optionNumbers: {
    alignItems: 'flex-end',
    gap: 2,
  },
  optionProjection: {
    ...type.headline,
    fontVariant: ['tabular-nums'],
  },
  optionDelta: {
    ...type.subhead,
    fontVariant: ['tabular-nums'],
  },
  tradeoff: {
    ...type.subhead,
    color: color.text.secondary,
  },
  recommendedTag: {
    alignSelf: 'flex-start',
    backgroundColor: alpha(color.accent.goal, 0.14),
    borderRadius: radius.chip,
    paddingHorizontal: space.sm,
    paddingVertical: 3,
  },
  recommendedText: {
    ...type.caption,
    color: color.accent.goal,
  },
  deadEnd: {
    backgroundColor: color.bg.elevated,
    borderRadius: radius.inner,
    padding: space.lg,
    gap: space.xs,
  },
  deadEndText: {
    ...type.headline,
    color: color.state.atRisk,
  },
  deadEndRevised: {
    ...type.callout,
    color: color.text.secondary,
  },
  voiceBlock: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.border.hairline,
    paddingTop: space.md,
    gap: space.sm,
  },
  voiceScript: {
    ...type.subhead,
    color: color.text.secondary,
  },
  playButton: {
    alignSelf: 'flex-start',
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.border.strong,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
  },
  playLabel: {
    ...type.subhead,
    color: color.text.primary,
  },
})
