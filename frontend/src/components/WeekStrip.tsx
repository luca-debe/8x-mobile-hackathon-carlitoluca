import React, { useEffect } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated'
import type { Session } from '@/domain/contract'
import { haptic } from '@/design/haptics'
import { WEEKDAY_INITIAL, sameDay } from '@/format/dates'
import { duration } from '@/design/motion'
import { alpha, color, layout, radius, space } from '@/design/tokens'
import { type } from '@/design/typography'

interface Props {
  days: Date[]
  today: Date
  selected: Date
  sessions: Session[]
  onSelect: (day: Date) => void
}

/**
 * The week, seven columns wide, with a coloured tick per scheduled discipline.
 *
 * Today and the selected day have to be distinguishable from each other and
 * from everything else (stories 24, 25) — three states in one row. They are
 * separated by *kind* of mark rather than by shade:
 *
 * - today            — dim accent ring, accent numeral
 * - selected         — solid white disc, ink numeral
 * - today + selected — bright accent ring with a breathing halo
 *
 * Nothing here asks the user to compare two greys.
 */
export function WeekStrip({ days, today, selected, sessions, onSelect }: Props) {
  return (
    <View style={styles.row}>
      {days.map((day, i) => {
        const isToday = sameDay(day, today)
        const isSelected = sameDay(day, selected)
        const disciplines = [
          ...new Set(
            sessions
              .filter(
                (s) => sameDay(new Date(s.start), day) && s.discipline !== 'REST',
              )
              .map((s) => s.discipline),
          ),
        ]

        return (
          <Pressable
            key={day.toISOString()}
            style={styles.day}
            onPress={() => {
              haptic.select()
              onSelect(day)
            }}
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected }}
            accessibilityLabel={`${WEEKDAY_INITIAL[i]} ${day.getDate()}${
              isToday ? ', today' : ''
            }`}
          >
            <Text
              style={[styles.initial, (isToday || isSelected) && styles.initialActive]}
            >
              {WEEKDAY_INITIAL[i]}
            </Text>

            <View style={styles.discSlot}>
              {isToday && isSelected ? <TodayHalo /> : null}
              <View
                style={[
                  styles.disc,
                  isToday && !isSelected && styles.discToday,
                  isSelected && !isToday && styles.discSelected,
                  isToday && isSelected && styles.discNow,
                ]}
              >
                <Text
                  style={[
                    styles.date,
                    isToday && styles.dateToday,
                    isSelected && !isToday && styles.dateOnFill,
                    !isToday && !isSelected && styles.dateMuted,
                  ]}
                >
                  {day.getDate()}
                </Text>
              </View>
            </View>

            <View style={styles.ticks}>
              {disciplines.slice(0, 3).map((d) => (
                <View
                  key={d}
                  style={[styles.tick, { backgroundColor: color.discipline[d] }]}
                />
              ))}
            </View>
          </Pressable>
        )
      })}
    </View>
  )
}

/**
 * A slow breath around the current day. Ambient rather than responsive, like
 * the digest ring — the other place a linear loop is permitted.
 */
function TodayHalo() {
  const pulse = useSharedValue(0)
  const reducedMotion = useReducedMotion()

  useEffect(() => {
    if (reducedMotion) return
    pulse.value = withRepeat(
      withSequence(
        withTiming(1, {
          duration: duration.pulse / 2,
          easing: Easing.inOut(Easing.quad),
        }),
        withTiming(0, {
          duration: duration.pulse / 2,
          easing: Easing.inOut(Easing.quad),
        }),
      ),
      -1,
    )
  }, [pulse, reducedMotion])

  const style = useAnimatedStyle(() => ({
    opacity: 0.1 + pulse.value * 0.16,
    transform: [{ scale: 1 + pulse.value * 0.18 }],
  }))

  return <Animated.View style={[styles.halo, style]} />
}

const DISC = 32

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    paddingHorizontal: space.md,
  },
  day: {
    flex: 1,
    alignItems: 'center',
    gap: 5,
    minHeight: layout.minTapTarget,
  },
  initial: { ...type.micro, color: color.text.tertiary },
  initialActive: { color: color.text.secondary },

  discSlot: {
    width: DISC,
    height: DISC,
    alignItems: 'center',
    justifyContent: 'center',
  },
  halo: {
    position: 'absolute',
    width: DISC,
    height: DISC,
    borderRadius: radius.pill,
    backgroundColor: color.accent.goal,
  },
  disc: {
    width: DISC,
    height: DISC,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  discToday: {
    borderWidth: 1.5,
    borderColor: alpha(color.accent.goal, 0.4),
  },
  discSelected: {
    backgroundColor: color.text.primary,
  },
  /* An accent FILL means "act on this". Today is a place, not an action, so
     it gets the brightest ring on the row and the halo instead. */
  discNow: {
    borderWidth: 1.5,
    borderColor: color.accent.goal,
    backgroundColor: alpha(color.accent.goal, 0.1),
  },

  date: { ...type.data, fontSize: 15, letterSpacing: -0.6 },
  dateToday: { color: color.accent.goal },
  dateOnFill: { color: color.text.inverse },
  dateMuted: { color: color.text.tertiary },

  ticks: {
    flexDirection: 'row',
    gap: 3,
    height: 3,
  },
  tick: {
    width: 7,
    height: 3,
    borderRadius: 1.5,
  },
})
