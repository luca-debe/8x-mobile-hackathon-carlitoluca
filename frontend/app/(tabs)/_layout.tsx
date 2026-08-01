import React from 'react'
import { ColorValue, Text } from 'react-native'
import { Tabs } from 'expo-router'
import { color } from '@/design/tokens'
import { type } from '@/design/typography'

const icon = (glyph: string) => {
  const Icon = ({ color: tint }: { color: ColorValue }) => (
    <Text style={{ fontSize: 20, color: tint }}>{glyph}</Text>
  )
  Icon.displayName = `TabIcon(${glyph})`
  return Icon
}

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: color.text.primary,
        tabBarInactiveTintColor: color.text.tertiary,
        tabBarStyle: {
          backgroundColor: color.bg.base,
          borderTopColor: color.border.hairline,
        },
        tabBarLabelStyle: { ...type.caption, letterSpacing: 0 },
        sceneStyle: { backgroundColor: color.bg.base },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: 'Today', tabBarIcon: icon('☀') }}
      />
      <Tabs.Screen name="week" options={{ title: 'Week', tabBarIcon: icon('▦') }} />
      <Tabs.Screen name="plan" options={{ title: 'Plan', tabBarIcon: icon('◷') }} />
    </Tabs>
  )
}
