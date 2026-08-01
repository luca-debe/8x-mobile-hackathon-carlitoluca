import React from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import type { Session } from '@/domain/contract'
import { haptic } from '@/design/haptics'
import { WEEKDAY_SHORT, sameDay } from '@/format/dates'
import { color, layout, radius, space } from '@/design/tokens'
import { type } from '@/design/typography'

interface Props {
  days: Date[]
  today: Date
  selected: Date
  sessions: Session[]
  onSelect: (day: Date) => void
}

/**
 * Seven days with a coloured dot per scheduled discipline. Today and the
 * selected day are visually distinct from each other. Stories 24, 25.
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
            accessibilityLabel={`${WEEKDAY_SHORT[i]} ${day.getDate()}${
              isToday ? ', today' : ''
            }`}
          >
            <Text style={styles.label}>{WEEKDAY_SHORT[i]}</Text>
            <View
              style={[
                styles.pill,
                isToday && styles.pillToday,
                isSelected && styles.pillSelected,
              ]}
            >
              <Text
                style={[
                  styles.date,
                  isSelected && styles.dateSelected,
                  !isToday && !isSelected && styles.dateMuted,
                ]}
              >
                {day.getDate()}
              </Text>
            </View>
            <View style={styles.dots}>
              {disciplines.slice(0, 3).map((d) => (
                <View
                  key={d}
                  style={[styles.dot, { backgroundColor: color.discipline[d] }]}
                />
              ))}
            </View>
          </Pressable>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    paddingHorizontal: space.md,
  },
  day: {
    flex: 1,
    alignItems: 'center',
    gap: space.xs,
    minHeight: layout.minTapTarget,
  },
  label: { ...type.micro },
  pill: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  /** Today is a filled slate circle. */
  pillToday: {
    backgroundColor: color.bg.elevated,
  },
  /** The selected day is white and wins over the today treatment. */
  pillSelected: {
    backgroundColor: color.text.primary,
  },
  date: {
    ...type.headline,
    fontWeight: '600',
  },
  dateSelected: {
    color: color.text.inverse,
  },
  dateMuted: {
    color: color.text.tertiary,
  },
  dots: {
    flexDirection: 'row',
    gap: 3,
    height: 6,
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 1.5,
  },
})
