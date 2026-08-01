import React from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import type { Insight } from '@/domain/contract'
import { color, radius, space } from '@/design/tokens'
import { type } from '@/design/typography'
import { GoalRing } from './GoalRing'

const STATE_COLOR: Record<Insight['state'], string> = {
  ON_TRACK: color.state.onTrack,
  COMPROMISE: color.state.compromise,
  AT_RISK: color.state.atRisk,
  NEUTRAL: color.text.secondary,
}

/** Glanceable status without a dashboard screen. Story 30. */
export function InsightCarousel({ insights }: { insights: Insight[] }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.scroll}
    >
      {insights.map((insight) => (
        <View
          key={insight.id}
          style={styles.card}
          accessibilityRole="summary"
          accessibilityLabel={`${insight.title}: ${insight.value}${insight.caption ? `, ${insight.caption}` : ''}`}
        >
          <View style={styles.cardTop}>
            <Text style={styles.cardTitle} numberOfLines={1}>
              {insight.title}
            </Text>
            {insight.progress !== null ? (
              <GoalRing
                progress={insight.progress}
                size={20}
                strokeWidth={2.5}
                tint={STATE_COLOR[insight.state]}
              />
            ) : null}
          </View>

          <Text style={[styles.value, { color: STATE_COLOR[insight.state] }]}>
            {insight.value}
          </Text>

          {insight.caption ? (
            <Text style={styles.caption} numberOfLines={2}>
              {insight.caption}
            </Text>
          ) : null}
        </View>
      ))}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  scroll: {
    paddingHorizontal: space.gutter,
    gap: space.md,
  },
  card: {
    width: 168,
    backgroundColor: color.bg.surface,
    borderRadius: radius.card,
    padding: space.lg,
    gap: space.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.border.hairline,
    justifyContent: 'space-between',
    minHeight: 124,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  cardTitle: {
    ...type.caption,
    flex: 1,
  },
  value: {
    ...type.title1,
    fontVariant: ['tabular-nums'],
  },
  caption: {
    ...type.subhead,
    color: color.text.tertiary,
  },
})
