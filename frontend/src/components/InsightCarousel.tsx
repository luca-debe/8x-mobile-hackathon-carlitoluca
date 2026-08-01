import React from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import type { Insight } from '@/domain/contract'
import { alpha, color, layout, radius, space } from '@/design/tokens'
import { type } from '@/design/typography'
import { Surface } from './Surface'

const STATE_COLOR: Record<Insight['state'], string> = {
  ON_TRACK: color.state.onTrack,
  COMPROMISE: color.state.compromise,
  AT_RISK: color.state.atRisk,
  NEUTRAL: color.text.secondary,
}

/**
 * A state colour on the number is a claim that something is wrong. Cards that
 * are fine stay white, so the one amber number in the row is impossible to
 * miss — which is the entire point of having states.
 */
const needsAttention = (state: Insight['state']) =>
  state === 'COMPROMISE' || state === 'AT_RISK'

/** Glanceable status without a dashboard screen. Story 30. */
export function InsightCarousel({ insights }: { insights: Insight[] }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      decelerationRate="fast"
      snapToAlignment="start"
      snapToInterval={layout.metricCard + space.md}
      contentContainerStyle={styles.scroll}
    >
      {insights.map((insight) => {
        const tint = STATE_COLOR[insight.state]
        return (
          <Surface
            key={insight.id}
            style={styles.card}
            accessibilityRole="summary"
            accessibilityLabel={`${insight.title}: ${insight.value}${insight.caption ? `, ${insight.caption}` : ''}`}
          >
            <View style={styles.cardBody}>
              <Text style={styles.title} numberOfLines={1}>
                {insight.title.toUpperCase()}
              </Text>

              <View style={styles.valueBlock}>
                <Text
                  style={[styles.value, needsAttention(insight.state) && { color: tint }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {insight.value}
                </Text>
                {insight.caption ? (
                  <Text style={styles.caption} numberOfLines={2}>
                    {insight.caption}
                  </Text>
                ) : null}
              </View>
            </View>

            {insight.progress !== null ? (
              <View style={styles.track}>
                <View
                  style={[
                    styles.fill,
                    {
                      width: `${Math.max(0, Math.min(1, insight.progress)) * 100}%`,
                      backgroundColor: tint,
                    },
                  ]}
                />
              </View>
            ) : (
              <View style={styles.trackPlaceholder} />
            )}
          </Surface>
        )
      })}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  scroll: {
    paddingHorizontal: space.gutter,
    gap: space.md,
  },
  card: {
    width: layout.metricCard,
    height: 138,
    justifyContent: 'space-between',
  },
  cardBody: {
    flex: 1,
    padding: space.lg,
    paddingBottom: space.md,
    justifyContent: 'space-between',
    gap: space.sm,
  },
  title: {
    ...type.caption,
    fontSize: 10,
    letterSpacing: 0.9,
    color: color.text.tertiary,
  },
  valueBlock: { gap: 3 },
  value: {
    ...type.dataLarge,
  },
  caption: {
    ...type.subhead,
    fontSize: 12,
    lineHeight: 16,
    color: color.text.tertiary,
  },
  track: {
    height: 3,
    backgroundColor: alpha(color.text.primary, 0.07),
    borderRadius: radius.pill,
  },
  fill: {
    height: 3,
    borderRadius: radius.pill,
  },
  /** Keeps every card the same height whether or not it has a progress value. */
  trackPlaceholder: { height: 3 },
})
