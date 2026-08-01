import React from 'react'
import { ColorValue, StyleSheet } from 'react-native'
import { Tabs } from 'expo-router'
import { Icon, type IconName } from '@/components/Icon'
import { color } from '@/design/tokens'
import { type } from '@/design/typography'

const icon = (glyph: IconName) => {
  const TabIcon = ({ color: tint }: { color: ColorValue }) => (
    <Icon name={glyph} size={21} tint={tint as string} weight={1.7} />
  )
  TabIcon.displayName = `TabIcon(${glyph})`
  return TabIcon
}

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: color.accent.goal,
        tabBarInactiveTintColor: color.text.tertiary,
        tabBarStyle: {
          backgroundColor: color.bg.void,
          borderTopColor: color.border.faint,
          borderTopWidth: StyleSheet.hairlineWidth,
        },
        tabBarLabelStyle: { ...type.micro, textTransform: 'uppercase' },
        sceneStyle: { backgroundColor: color.bg.base },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Today', tabBarIcon: icon('sun') }} />
      <Tabs.Screen
        name="week"
        options={{ title: 'Week', tabBarIcon: icon('calendar') }}
      />
      <Tabs.Screen name="plan" options={{ title: 'Plan', tabBarIcon: icon('chart') }} />
    </Tabs>
  )
}
