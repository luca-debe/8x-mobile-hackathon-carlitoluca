import React from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import type { ProposedChange } from '@shared/coach'
import { haptic } from '@/design/haptics'
import { alpha, color, radius, space } from '@/design/tokens'
import { type } from '@/design/typography'
import type { CoachTurn } from '@/coach/useCoachTurn'
import { Surface } from './Surface'
import { VoiceBrief } from './VoiceBrief'

interface Props {
  turn: CoachTurn
  /** Applies the proposal. Null hides the approve control. */
  onApprove?: ((changes: ProposedChange[]) => void) | null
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
          <Text style={styles.headline}>{headlineFor(turn)}</Text>

          {changes.map((change) => (
            <ChangeRow
              key={`${change.trainingEventId}-${change.action}`}
              change={change}
              title={resolveTitle?.(change.trainingEventId) ?? change.trainingEventId}
            />
          ))}

          {/* The reply is spoken and written from the same string. */}
          <VoiceBrief
            script={turn.outcome.message}
            cacheKey={`coach-${turn.feedback?.slice(0, 24) ?? 'reply'}`}
            enabled={voiceEnabled}
            label="COACH"
          />

          {onApprove && changes.length > 0 ? (
            <Pressable
              style={styles.approveButton}
              accessibilityRole="button"
              onPress={() => {
                haptic.commit()
                onApprove(changes)
              }}
            >
              <Text style={styles.approveLabel}>Apply these changes</Text>
            </Pressable>
          ) : null}
        </>
      ) : null}
    </View>
  )
}

/** The line the coach leads with, by what it concluded. */
export function headlineFor(turn: CoachTurn): string {
  switch (turn.outcome?.status) {
    case 'proposal':
      return 'Here is what I would change.'
    case 'goal_revision_required':
      return 'Your target needs revisiting.'
    default:
      return 'Nothing needs to change.'
  }
}

export function failureCopy(turn: CoachTurn): string {
  return turn.failure === 'NOT_UNDERSTOOD'
    ? 'I did not catch that. Say it again, or type it.'
    : 'I could not reach the planner. Try again in a moment.'
}

function ChangeRow({ change, title }: { change: ProposedChange; title: string }) {
  return (
    <Surface style={styles.change}>
      <View style={styles.changeBody}>
        <View style={styles.changeHeader}>
          <Text style={styles.changeAction}>
            {change.action === 'move' ? 'MOVE' : 'EDIT'}
          </Text>
          <Text style={styles.changeTitle} numberOfLines={1}>
            {title}
          </Text>
        </View>
        <Text style={styles.changeReason}>{change.reason}</Text>

        {Object.entries(change.after).map(([field, value]) => (
          <Text key={field} style={styles.changeField}>
            {field} → {value}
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
})
