import React from 'react'
import { View } from 'react-native'
import { StatusBar } from 'expo-status-bar'
import { Stack } from 'expo-router'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { useAppFonts } from '@/design/fonts'
import { color } from '@/design/tokens'

export default function RootLayout() {
  const fontsReady = useAppFonts()

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: color.bg.base }}>
      <SafeAreaProvider>
        <StatusBar style="light" />
        {/* Hold on the base colour rather than painting the UI in the system
            font and reflowing a beat later. The wait is a frame or two off
            bundled files; a visible font swap would be the first thing anyone
            notices about the app. */}
        {fontsReady ? (
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: color.bg.base },
            }}
          >
            <Stack.Screen name="(tabs)" />
            {/* The coach covers the day rather than sliding in beside it —
                talking to something in front of a dashboard is awkward. */}
            <Stack.Screen
              name="coach"
              options={{ presentation: 'fullScreenModal', animation: 'fade' }}
            />
          </Stack>
        ) : (
          <View style={{ flex: 1, backgroundColor: color.bg.base }} />
        )}
      </SafeAreaProvider>
    </GestureHandlerRootView>
  )
}
