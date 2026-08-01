import React from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { itemSubtitle, itemTint } from '@/design/items'
import { alpha, color, layout, radius, space } from '@/design/tokens'
import { type } from '@/design/typography'
import { formatClock, formatRelativeDay } from '@/format/time'
import type { UpcomingEntry } from '@/today/upcoming'
import { Icon } from './Icon'
import { Surface } from './Surface'

interface Props {
  entries: UpcomingEntry[]
  now: Date
  onPress: (entry: UpcomingEntry) => void
}

interface DayGroup {
  key: string
  label: string
  entries: UpcomingEntry[]
}

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`

function groupByDay(entries: UpcomingEntry[], now: Date): DayGroup[] {
  const groups: DayGroup[] = []
  for (const entry of entries) {
    const key = dayKey(entry.start)
    const last = groups.at(-1)
    if (last?.key === key) last.entries.push(entry)
    else
      groups.push({
        key,
        label: formatRelativeDay(entry.start, now).toUpperCase(),
        entries: [entry],
      })
  }
  return groups
}

/**
 * What comes after the hero, as a time-ordered rail.
 *
 * Times sit in a fixed-width mono column so they form a straight edge down the
 * card — the same reason a printed timetable aligns its times. Work and
 * training share the rail, because the premise is one life rather than two
 * calendars, and they are told apart by the colour of the mark alone.
 */
export function UpcomingList({ entries, now, onPress }: Props) {
  const groups = groupByDay(entries, now)

  return (
    <Surface>
      <View style={styles.body}>
        {groups.map((group, gi) => (
          <View key={group.key} style={styles.group}>
            <Text style={[styles.dayLabel, gi > 0 && styles.dayLabelSpaced]}>
              {group.label}
            </Text>
            {group.entries.map((entry) => (
              <Row
                key={entry.item.id}
                entry={entry}
                onPress={() => onPress(entry)}
              />
            ))}
          </View>
        ))}
      </View>
    </Surface>
  )
}

function Row({ entry, onPress }: { entry: UpcomingEntry; onPress: () => void }) {
  const tint = itemTint(entry.item, entry.conflicted)
  const movable = entry.item.mobility === 'MOVABLE'
  const subtitle = itemSubtitle(entry.item)

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${entry.item.title} at ${formatClock(entry.start)}${entry.conflicted ? ', in conflict' : ''}`}
      style={styles.row}
    >
      <Text style={styles.time}>{formatClock(entry.start)}</Text>

      {/* Movable training gets a solid mark, fixed commitments a hollow one.
          Fixed vs movable is the load-bearing distinction in the data model,
          so it is the one thing the row states without words. */}
      <View
        style={[
          styles.mark,
          movable
            ? { backgroundColor: tint }
            : { borderColor: alpha(tint, 0.75), borderWidth: 1.5 },
        ]}
      />

      <View style={styles.rowText}>
        <Text
          style={[styles.rowTitle, !movable && styles.rowTitleFixed]}
          numberOfLines={1}
        >
          {entry.item.title}
        </Text>
        {subtitle ? (
          <Text style={styles.rowSub} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>

      {entry.conflicted ? (
        <Icon name="alert" size={15} tint={color.state.atRisk} />
      ) : null}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  body: {
    paddingVertical: space.lg,
    paddingHorizontal: space.xl,
  },
  group: { gap: space.sm },
  dayLabel: {
    ...type.caption,
    color: color.text.tertiary,
    marginBottom: 2,
  },
  dayLabelSpaced: { marginTop: space.lg },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: layout.minTapTarget,
  },
  time: {
    ...type.data,
    fontSize: 13,
    width: 40,
    color: color.text.tertiary,
  },
  mark: {
    width: 9,
    height: 9,
    borderRadius: radius.pill,
  },
  rowText: { flex: 1 },
  rowTitle: {
    ...type.body,
    fontSize: 14,
    color: color.text.primary,
  },
  /** Fixed commitments are recessive: the user cannot act on them. Story 32. */
  rowTitleFixed: { color: color.text.secondary },
  rowSub: {
    ...type.micro,
    color: color.text.tertiary,
    textTransform: 'none',
    letterSpacing: 0,
    fontSize: 11,
  },
})
