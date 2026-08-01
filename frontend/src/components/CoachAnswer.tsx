import React from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import type { EditableEventField, ProposedChange } from '@shared/coach'
import { haptic } from '@/design/haptics'
import { formatClock, formatRelativeDay } from '@/format/time'
import { now as clockNow } from '@/runtime/clock'
import { alpha, color, radius, space } from '@/design/tokens'
import { type } from '@/design/typography'
import type { CoachTurn } from '@/coach/useCoachTurn'
import { Icon } from './Icon'
import { Surface } from './Surface'
import { VoiceBrief } from './VoiceBrief'

interface Props {
  turn: CoachTurn
  /** Applies the proposal. Null hides the approve control. */
  onApprove?: ((changes: ProposedChange[]) => void) | null
  /**
   * Set once the proposal has landed in the plan. Swaps the approve control
   * for a confirmation, so "I would change" and "I changed" are never the same
   * screen — the athlete has to be able to tell which one they are looking at.
   */
  applied?: boolean
  /** Resolves a training event id to a session title, when the caller can. */
  resolveTitle?: (trainingEventId: string) => string | null
  /** The athlete's `Preferences.voiceEnabled`. */
  voiceEnabled?: boolean
}

/**
 * What came back from a coach turn.
 *
 * Nothing here applies a change. Every proposal is reviewed first, which is the
 * backend's own rule — "you never apply anything" — carried into the UI.
 */
export function CoachAnswer({
  turn,
  onApprove = null,
  applied = false,
  resolveTitle,
  voiceEnabled = true,
}: Props) {
  const changes = turn.outcome?.changes ?? []

  return (
    <View style={styles.root}>
      {/* What we heard, shown before it is acted on. An athlete has to be able
          to catch "felt off" transcribed as "felt fine" before a plan changes
          because of it. Story 58. */}
      {turn.feedback ? (
        <View style={styles.heardBlock}>
          <Text style={styles.eyebrow}>YOU SAID</Text>
          <Text style={styles.heard}>{turn.feedback}</Text>
        </View>
      ) : null}

      {turn.state === 'FAILED' ? (
        <Text style={styles.failure}>{failureCopy(turn)}</Text>
      ) : null}

      {turn.outcome ? (
        <>
          <Text style={styles.headline}>{headlineFor(turn, applied)}</Text>

          {changes.map((change) => (
            <ChangeRow
              key={`${change.trainingEventId}-${change.action}`}
              change={change}
              title={resolveTitle?.(change.trainingEventId) ?? change.trainingEventId}
              applied={applied}
            />
          ))}

          {/* The reply is spoken and written from the same string. */}
          <VoiceBrief
            script={turn.outcome.message}
            cacheKey={`coach-${turn.feedback?.slice(0, 24) ?? 'reply'}`}
            enabled={voiceEnabled}
            label="COACH"
          />

          {changes.length > 0 && applied ? (
            <View style={styles.appliedRow} accessibilityRole="summary">
              <View style={styles.appliedMark}>
                <Icon name="check" size={14} tint={color.text.inverse} weight={2.6} />
              </View>
              <Text style={styles.appliedLabel}>
                {changes.length === 1
                  ? 'Applied to your plan'
                  : `${changes.length} changes applied to your plan`}
              </Text>
            </View>
          ) : null}

          {onApprove && changes.length > 0 && !applied ? (
            <Pressable
              style={styles.approveButton}
              accessibilityRole="button"
              accessibilityLabel="Apply these changes"
              onPress={() => {
                haptic.success()
                onApprove(changes)
              }}
            >
              <Text style={styles.approveLabel}>
                {changes.length === 1 ? 'Apply this change' : 'Apply these changes'}
              </Text>
            </Pressable>
          ) : null}
        </>
      ) : null}
    </View>
  )
}

/** The line the coach leads with, by what it concluded — and whether it happened. */
export function headlineFor(turn: CoachTurn, applied = false): string {
  switch (turn.outcome?.status) {
    case 'proposal':
      // Conditional until it lands, past tense after. The same sentence for
      // both would leave the athlete unsure whether their plan had moved.
      return applied ? 'Here is what I changed.' : 'Here is what I would change.'
    case 'goal_revision_required':
      return 'Your target needs revisiting.'
    default:
      return 'Nothing needs to change.'
  }
}

/**
 * Why it broke, specifically.
 *
 * "I did not catch that" for every ear failure is the kind of copy that costs
 * an hour of debugging: a missing key, a refused key and a silent room all read
 * the same. The transcription reason takes precedence over the generic line
 * when there is one, because it is the one that tells you what to do next.
 */
export function failureCopy(turn: CoachTurn): string {
  switch (turn.voiceFailure) {
    case 'NOT_CONFIGURED':
      return 'No speech-to-text configured. Set EXPO_PUBLIC_ELEVENLABS_API_KEY in .env.local and restart Expo.'
    case 'EMPTY_INPUT':
      return 'I did not hear anything. Say it again, or type it.'
    case 'NETWORK_ERROR':
      return 'I could not reach ElevenLabs. Check the connection and try again.'
    case 'BAD_STATUS':
      return 'ElevenLabs refused that request. The key is probably wrong or out of credit.'
    case 'BAD_PAYLOAD':
      return 'ElevenLabs sent back something I could not read.'
    default:
      break
  }
  return turn.failure === 'NOT_UNDERSTOOD'
    ? 'I did not catch that. Say it again, or type it.'
    : 'I could not reach the planner. Try again in a moment.'
}

const FIELD_LABEL: Record<EditableEventField, string> = {
  startTime: 'Starts',
  endTime: 'Ends',
  title: 'Title',
  description: 'Notes',
  runType: 'Type',
  distance: 'Distance',
  pace: 'Pace',
}

const ISO_STAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/

/**
 * The proposal speaks the wire's language. An ISO stamp is not something an
 * athlete can check at a glance, and checking it is the entire point of showing
 * the change before applying it.
 */
function readable(value: string): string {
  if (!ISO_STAMP.test(value)) return value
  const when = new Date(value)
  if (Number.isNaN(when.getTime())) return value
  return `${formatRelativeDay(when, clockNow())} ${formatClock(when)}`
}

function ChangeRow({
  change,
  title,
  applied,
}: {
  change: ProposedChange
  title: string
  applied: boolean
}) {
  return (
    <Surface style={[styles.change, applied && styles.changeApplied]}>
      <View style={styles.changeBody}>
        <View style={styles.changeHeader}>
          <Text style={[styles.changeAction, applied && styles.changeActionDone]}>
            {applied ? 'CHANGED' : change.action === 'move' ? 'MOVE' : 'EDIT'}
          </Text>
          <Text style={styles.changeTitle} numberOfLines={1}>
            {title}
          </Text>
        </View>
        <Text style={styles.changeReason}>{change.reason}</Text>

        {Object.entries(change.after).map(([field, value]) => (
          <Text key={field} style={styles.changeField}>
            {FIELD_LABEL[field as EditableEventField] ?? field}
            {'  →  '}
            {readable(value)}
          </Text>
        ))}
      </View>
    </Surface>
  )
}

const styles = StyleSheet.create({
  root: { gap: space.md },
  eyebrow: { ...type.caption },
  headline: { ...type.serifCard },
  heardBlock: {
    backgroundColor: alpha(color.text.primary, 0.05),
    borderRadius: radius.inner,
    borderWidth: 1,
    borderColor: color.border.faint,
    padding: space.md,
    gap: space.xs,
  },
  heard: { ...type.body, color: color.text.primary },
  failure: { ...type.callout, color: color.state.atRisk },

  change: { borderRadius: radius.inner },
  changeApplied: { borderColor: alpha(color.accent.goal, 0.35) },
  changeBody: { padding: space.md, gap: space.xs },
  changeHeader: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  changeAction: {
    ...type.micro,
    color: color.accent.goal,
    backgroundColor: alpha(color.accent.goal, 0.12),
    borderRadius: radius.tag,
    paddingHorizontal: space.xs,
    paddingVertical: 2,
    overflow: 'hidden',
  },
  changeActionDone: {
    color: color.text.inverse,
    backgroundColor: color.accent.goal,
  },
  changeTitle: { ...type.headline, flex: 1 },
  changeReason: { ...type.subhead, color: color.text.secondary },
  changeField: { ...type.data, fontSize: 12, color: color.text.tertiary },

  approveButton: {
    borderRadius: radius.pill,
    backgroundColor: color.accent.goal,
    paddingVertical: space.md + 1,
    alignItems: 'center',
  },
  approveLabel: {
    ...type.micro,
    color: color.text.inverse,
    textTransform: 'uppercase',
  },

  appliedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: space.xs,
  },
  appliedMark: {
    width: 22,
    height: 22,
    borderRadius: radius.pill,
    backgroundColor: color.accent.goal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  appliedLabel: { ...type.micro, color: color.accent.goal, textTransform: 'uppercase' },
})
