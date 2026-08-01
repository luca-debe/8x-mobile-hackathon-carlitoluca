import React, { useState } from 'react'
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { ProposedChange } from '@shared/coach'
import { haptic } from '@/design/haptics'
import { absoluteFill, alpha, color, radius, scrim, space } from '@/design/tokens'
import { type } from '@/design/typography'
import type { CoachTurn } from '@/coach/useCoachTurn'
import { VoiceBrief } from './VoiceBrief'

interface Props {
  turn: CoachTurn
  onClose: () => void
  /** Applies the proposal. Null hides the approve control. */
  onApprove?: ((changes: ProposedChange[]) => void) | null
  /** Resolves a training event id to a session title, when the caller can. */
  resolveTitle?: (trainingEventId: string) => string | null
  /** The athlete's `Preferences.voiceEnabled`. */
  voiceEnabled?: boolean
}

/**
 * Talking to the coach. The other half of the conflict sheet.
 *
 * The conflict sheet prices a decision the app noticed. This is the athlete
 * raising something the app could not have known — a sore knee, an unlogged
 * trip — in their own words, and getting a proposal back.
 *
 * Two input paths reach the same `submit`: the microphone and the keyboard.
 * The keyboard is not a fallback, it is the guaranteed path — SPEC.md story 57
 * makes voice opt-in per interaction, which means the app has to work for
 * someone who never opts in.
 *
 * Nothing here applies a change. Every proposal is reviewed, which is the
 * backend's own rule ("You never apply anything") carried into the UI.
 */
export function CoachSheet({
  turn,
  onClose,
  onApprove = null,
  resolveTitle,
  voiceEnabled = true,
}: Props) {
  const insets = useSafeAreaInsets()
  const [typed, setTyped] = useState('')

  const busy = turn.state === 'TRANSCRIBING' || turn.state === 'THINKING'

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel="Dismiss" />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + space.xl }]}>
        <View style={styles.grabber} />

        <Text style={styles.eyebrow}>COACH</Text>
        <Text style={styles.title}>{titleFor(turn)}</Text>

        <ScrollView
          contentContainerStyle={styles.body}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* What we heard, shown before it is acted on. An athlete has to be
              able to catch "felt off" transcribed as "felt fine" before a plan
              changes because of it. */}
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
              {turn.outcome.changes.map((change) => (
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

              {onApprove && turn.outcome.changes.length > 0 ? (
                <Pressable
                  style={styles.approveButton}
                  accessibilityRole="button"
                  onPress={() => {
                    haptic.commit()
                    onApprove(turn.outcome!.changes)
                  }}
                >
                  <Text style={styles.approveLabel}>Apply these changes</Text>
                </Pressable>
              ) : null}
            </>
          ) : null}
        </ScrollView>

        <View style={styles.inputRow}>
          <TextInput
            style={styles.input}
            value={typed}
            onChangeText={setTyped}
            placeholder="How did the session go?"
            placeholderTextColor={color.text.tertiary}
            editable={!busy}
            multiline
            accessibilityLabel="Tell the coach how it went"
            onSubmitEditing={() => {
              if (!typed.trim()) return
              void turn.submit(typed)
              setTyped('')
            }}
          />

          {turn.canListen ? (
            <Pressable
              style={[styles.mic, turn.state === 'LISTENING' && styles.micLive]}
              accessibilityRole="button"
              accessibilityLabel={
                turn.state === 'LISTENING' ? 'Stop recording and send' : 'Record what you want to say'
              }
              accessibilityState={{ busy }}
              disabled={busy}
              onPress={() => {
                haptic.select()
                if (turn.state === 'LISTENING') void turn.finish()
                else void turn.listen()
              }}
            >
              <Text style={styles.micGlyph}>{turn.state === 'LISTENING' ? '■' : '◉'}</Text>
            </Pressable>
          ) : null}

          <Pressable
            style={styles.send}
            accessibilityRole="button"
            accessibilityLabel="Send"
            disabled={busy || !typed.trim()}
            onPress={() => {
              if (!typed.trim()) return
              haptic.select()
              void turn.submit(typed)
              setTyped('')
            }}
          >
            <Text style={styles.sendGlyph}>↑</Text>
          </Pressable>
        </View>

        {turn.permissionDenied ? (
          <Text style={styles.note}>
            Microphone access is off. Type instead, or enable it in Settings.
          </Text>
        ) : null}
      </View>
    </Modal>
  )
}

function titleFor(turn: CoachTurn): string {
  switch (turn.state) {
    case 'LISTENING':
      return 'Listening.'
    case 'TRANSCRIBING':
      return 'Getting that down.'
    case 'THINKING':
      return 'Working out what that changes.'
    case 'ANSWERED':
      return headlineFor(turn)
    case 'FAILED':
      return 'That did not go through.'
    default:
      return 'Tell me how it went.'
  }
}

function headlineFor(turn: CoachTurn): string {
  switch (turn.outcome?.status) {
    case 'proposal':
      return 'Here is what I would change.'
    case 'goal_revision_required':
      return 'Your target needs revisiting.'
    default:
      return 'Nothing needs to change.'
  }
}

function failureCopy(turn: CoachTurn): string {
  return turn.failure === 'NOT_UNDERSTOOD'
    ? 'I did not catch that. Say it again, or type it.'
    : 'I could not reach the planner. Try again in a moment.'
}

function ChangeRow({ change, title }: { change: ProposedChange; title: string }) {
  return (
    <View style={styles.change}>
      <View style={styles.changeHeader}>
        <Text style={styles.changeAction}>{change.action === 'move' ? 'MOVE' : 'EDIT'}</Text>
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
  )
}

const styles = StyleSheet.create({
  scrim: { ...absoluteFill, backgroundColor: scrim },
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
    gap: space.sm,
  },
  grabber: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: radius.pill,
    backgroundColor: color.border.strong,
    marginBottom: space.sm,
  },
  eyebrow: { ...type.caption, textTransform: 'uppercase' },
  title: { ...type.title2 },
  body: { gap: space.md, paddingVertical: space.md },
  heardBlock: {
    backgroundColor: color.bg.elevated,
    borderRadius: radius.inner,
    padding: space.md,
    gap: space.xs,
  },
  heard: { ...type.body, color: color.text.primary },
  failure: { ...type.callout, color: color.state.atRisk },
  change: {
    borderRadius: radius.inner,
    borderWidth: 1,
    borderColor: color.border.hairline,
    padding: space.md,
    gap: space.xs,
  },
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
  changeField: { ...type.micro, color: color.text.tertiary },
  approveButton: {
    borderRadius: radius.pill,
    backgroundColor: color.accent.goal,
    paddingVertical: space.md,
    alignItems: 'center',
  },
  approveLabel: { ...type.headline, color: color.text.inverse },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.border.hairline,
    paddingTop: space.md,
  },
  input: {
    flex: 1,
    ...type.body,
    maxHeight: 96,
    backgroundColor: color.bg.elevated,
    borderRadius: radius.inner,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  mic: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.border.strong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  micLive: {
    borderColor: color.state.atRisk,
    backgroundColor: alpha(color.state.atRisk, 0.16),
  },
  micGlyph: { fontSize: 16, color: color.text.primary },
  send: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: color.bg.elevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendGlyph: { fontSize: 18, color: color.text.primary },
  note: { ...type.micro, color: color.text.tertiary },
})
