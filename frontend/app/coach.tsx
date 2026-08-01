import React, { useCallback, useMemo, useState } from 'react'
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import { Backdrop } from '@/components/Backdrop'
import { CoachAnswer } from '@/components/CoachAnswer'
import { Icon } from '@/components/Icon'
import { VoiceOrb } from '@/components/VoiceOrb'
import { useCoachTurn, type CoachTurn } from '@/coach/useCoachTurn'
import { useDemoVoiceInput } from '@/voice/demoVoiceInput'
import { createVoiceClient } from '@/voice/elevenlabs'
import { haptic } from '@/design/haptics'
import { alpha, color, layout, radius, space } from '@/design/tokens'
import { type } from '@/design/typography'
import { now as clockNow } from '@/runtime/clock'
import { coach, usePlanStore } from '@/runtime/store'

/**
 * The coach room.
 *
 * A screen rather than a sheet, and empty on purpose. Talking to something is
 * an awkward thing to do in front of a dashboard, so the dashboard goes away:
 * one object, one line of text, and enough silence around it that speaking
 * feels like the obvious move.
 *
 * The turn is scoped to this screen. Closing the room ends the turn, which is
 * the honest model — there is no half-finished conversation parked behind the
 * home screen.
 *
 * The keyboard sits at the bottom and is not a fallback. SPEC.md story 57 makes
 * voice opt-in per interaction, so the app has to work for someone who never
 * opts in; both paths reach the same `submit`.
 */
export default function CoachScreen() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const now = useMemo(() => clockNow(), [])

  const sessions = usePlanStore((s) => s.sessions)
  const preferences = usePlanStore((s) => s.preferences)
  const applyCoachChanges = usePlanStore((s) => s.applyCoachChanges)

  /** Set once a proposal has actually landed in the plan, not merely offered. */
  const [applied, setApplied] = useState(false)
  /** A proposal naming sessions this device does not have. Rare, but not silent. */
  const [unmatched, setUnmatched] = useState(false)

  /**
   * With no ElevenLabs key configured the real recorder cannot open, so the
   * stand-in drives the same loop with scripted words. Everything past the
   * transcript is the live path — the request still crosses the seam and the
   * answer still comes from `coach`, fixture or backend.
   */
  const demoVoice = useDemoVoiceInput()
  const voiceConfigured = useMemo(() => createVoiceClient().config.mode !== 'DISABLED', [])

  /**
   * The fixture answers instantly, which reads as nothing having happened. A
   * beat of latency is what makes the thinking state legible; the live path
   * has plenty of its own and never reaches this branch.
   */
  const coachSource = useMemo(
    () =>
      voiceConfigured
        ? coach
        : {
            send: async (request: { feedback: string; today: string }) => {
              await new Promise((resolve) => setTimeout(resolve, 1100))
              return coach.send(request)
            },
          },
    [voiceConfigured],
  )

  const turn = useCoachTurn({
    coach: coachSource,
    today: now,
    voiceInput: voiceConfigured ? undefined : demoVoice,
  })
  const [typed, setTyped] = useState('')

  const busy = turn.state === 'TRANSCRIBING' || turn.state === 'THINKING'

  const tapOrb = useCallback(() => {
    if (busy) return
    haptic.select()
    setApplied(false)
    setUnmatched(false)
    if (turn.state === 'LISTENING') void turn.finish()
    else void turn.listen()
  }, [busy, turn])

  /**
   * The plan changes here and nowhere else in this screen. `applied` only
   * flips when the store reports rows it actually touched, so a proposal
   * naming a session this device does not have cannot show a tick.
   */
  const approve = useCallback(
    (changes: Parameters<typeof applyCoachChanges>[0]) => {
      if (applyCoachChanges(changes) > 0) setApplied(true)
      else setUnmatched(true)
    },
    [applyCoachChanges],
  )

  const send = useCallback(() => {
    const text = typed.trim()
    if (!text || busy) return
    haptic.select()
    setTyped('')
    void turn.submit(text)
  }, [busy, turn, typed])

  const answered = turn.state === 'ANSWERED' || turn.state === 'FAILED'

  return (
    <View style={styles.root}>
      <Backdrop />

      <View style={[styles.header, { paddingTop: insets.top + space.sm }]}>
        <View style={styles.headerLeft}>
          <Text style={styles.eyebrow}>COACH</Text>
          {/* Which ear is in use. Without this a scripted answer and a real one
              are indistinguishable, which is exactly the thing you need to know
              when you are checking whether the key works. */}
          <Text style={voiceConfigured ? styles.earLive : styles.earDemo}>
            {voiceConfigured ? 'LIVE MIC' : 'DEMO VOICE'}
          </Text>
        </View>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Close"
          style={styles.iconButton}
        >
          <Icon name="close" size={20} tint={color.text.secondary} />
        </Pressable>
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={insets.top}
      >
        <ScrollView
          contentContainerStyle={styles.body}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <Pressable
            onPress={tapOrb}
            disabled={busy || !turn.canListen}
            accessibilityRole="button"
            accessibilityLabel={micLabel(turn)}
            accessibilityState={{ busy }}
            style={styles.orbSlot}
          >
            <VoiceOrb size={ORB} state={turn.state} level={turn.level} />
          </Pressable>

          <Animated.View
            key={`${turn.state}-${applied}`}
            entering={FadeIn.duration(200)}
            style={styles.status}
          >
            <Text style={styles.statusLine}>
              {applied ? 'Your plan is updated' : statusFor(turn)}
            </Text>
            <Text style={styles.hint}>{hintFor(turn)}</Text>
          </Animated.View>

          {answered || turn.feedback ? (
            <Animated.View entering={FadeInDown.duration(260)} style={styles.answer}>
              <CoachAnswer
                turn={turn}
                onApprove={approve}
                applied={applied}
                resolveTitle={(id) => sessions.find((s) => s.id === id)?.title ?? null}
                voiceEnabled={preferences.voiceEnabled}
              />
              {unmatched ? (
                <Text style={styles.unmatched}>
                  Those sessions are not in this plan. Nothing was changed.
                </Text>
              ) : null}
              {answered ? (
                <Pressable
                  onPress={() => {
                    haptic.select()
                    setApplied(false)
                    setUnmatched(false)
                    turn.reset()
                  }}
                  accessibilityRole="button"
                  style={styles.again}
                >
                  <Text style={styles.againLabel}>Say something else</Text>
                </Pressable>
              ) : null}
            </Animated.View>
          ) : null}
        </ScrollView>

        <View style={[styles.inputRow, { paddingBottom: insets.bottom + space.md }]}>
          <TextInput
            style={styles.input}
            value={typed}
            onChangeText={setTyped}
            placeholder="Or type it"
            placeholderTextColor={color.text.tertiary}
            editable={!busy}
            multiline
            accessibilityLabel="Tell the coach how it went"
            onSubmitEditing={send}
          />
          <Pressable
            onPress={send}
            disabled={busy || !typed.trim()}
            accessibilityRole="button"
            accessibilityLabel="Send"
            style={[styles.send, typed.trim() && !busy && styles.sendReady]}
          >
            <Icon
              name="arrowUpRight"
              size={18}
              tint={typed.trim() && !busy ? color.text.inverse : color.text.tertiary}
            />
          </Pressable>
        </View>

        {turn.permissionDenied ? (
          <Text style={[styles.note, { paddingBottom: insets.bottom }]}>
            Microphone access is off. Type instead, or enable it in Settings.
          </Text>
        ) : null}
      </KeyboardAvoidingView>
    </View>
  )
}

const ORB = 232

/** The big line under the orb. Present tense, no encouragement. */
function statusFor(turn: CoachTurn): string {
  switch (turn.state) {
    case 'LISTENING':
      return 'Listening'
    case 'TRANSCRIBING':
      return 'Getting that down'
    case 'THINKING':
      return 'Working out what that changes'
    case 'ANSWERED':
      return 'Here is where that leaves you'
    case 'FAILED':
      return 'That did not go through'
    default:
      return 'Tell me how it went'
  }
}

function hintFor(turn: CoachTurn): string {
  if (!turn.canListen) return 'VOICE NOT CONFIGURED · TYPE BELOW'
  switch (turn.state) {
    case 'LISTENING':
      return 'TAP TO SEND'
    case 'TRANSCRIBING':
    case 'THINKING':
      return 'ONE MOMENT'
    case 'ANSWERED':
    case 'FAILED':
      return 'TAP TO SPEAK AGAIN'
    default:
      return 'TAP THE ORB AND SPEAK'
  }
}

function micLabel(turn: CoachTurn): string {
  if (turn.state === 'LISTENING') return 'Stop recording and send'
  return 'Record what you want to say'
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.bg.base },
  flex: { flex: 1 },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.gutter,
    paddingBottom: space.sm,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  eyebrow: { ...type.caption, color: color.text.secondary },
  earLive: {
    ...type.micro,
    color: color.accent.goal,
    backgroundColor: alpha(color.accent.goal, 0.12),
    borderRadius: radius.tag,
    paddingHorizontal: space.xs,
    paddingVertical: 2,
    overflow: 'hidden',
  },
  earDemo: {
    ...type.micro,
    color: color.text.tertiary,
    backgroundColor: alpha(color.text.primary, 0.06),
    borderRadius: radius.tag,
    paddingHorizontal: space.xs,
    paddingVertical: 2,
    overflow: 'hidden',
  },
  iconButton: {
    width: layout.minTapTarget,
    height: layout.minTapTarget,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -space.md,
  },

  body: {
    paddingHorizontal: space.gutter,
    paddingTop: space.xl,
    paddingBottom: space.section,
    alignItems: 'center',
    gap: space.xl,
  },
  orbSlot: { alignItems: 'center', justifyContent: 'center' },

  status: { alignItems: 'center', gap: space.sm },
  statusLine: { ...type.serifTitle, textAlign: 'center' },
  hint: { ...type.micro, color: color.text.tertiary },

  answer: { alignSelf: 'stretch', gap: space.lg, marginTop: space.sm },
  unmatched: { ...type.callout, color: color.state.atRisk },
  again: {
    alignSelf: 'center',
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.border.strong,
    paddingHorizontal: space.xl,
    height: layout.minTapTarget,
    justifyContent: 'center',
  },
  againLabel: { ...type.micro, color: color.text.secondary, textTransform: 'uppercase' },

  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: space.sm,
    paddingHorizontal: space.gutter,
    paddingTop: space.md,
    borderTopWidth: 1,
    borderTopColor: color.border.faint,
  },
  input: {
    flex: 1,
    ...type.body,
    maxHeight: 96,
    minHeight: layout.minTapTarget,
    backgroundColor: alpha(color.text.primary, 0.05),
    borderRadius: radius.inner,
    borderWidth: 1,
    borderColor: color.border.faint,
    paddingHorizontal: space.md,
    paddingVertical: space.sm + 2,
  },
  send: {
    width: layout.minTapTarget,
    height: layout.minTapTarget,
    borderRadius: radius.pill,
    backgroundColor: alpha(color.text.primary, 0.06),
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendReady: { backgroundColor: color.accent.goal },
  note: {
    ...type.micro,
    color: color.text.tertiary,
    paddingHorizontal: space.gutter,
  },
})
