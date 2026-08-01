import React, { useEffect } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated'
import type { Toast as ToastModel } from '@/plan/store'
import { color, radius, space } from '@/design/tokens'
import { type } from '@/design/typography'

const AUTO_DISMISS_MS = 5000

interface Props {
  toast: ToastModel | null
  onUndo: () => void
  onDismiss: () => void
  bottomOffset: number
}

/** Confirmation with a cheap escape hatch. Story 54. */
export function Toast({ toast, onUndo, onDismiss, bottomOffset }: Props) {
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(onDismiss, AUTO_DISMISS_MS)
    return () => clearTimeout(t)
  }, [toast, onDismiss])

  if (!toast) return null

  return (
    <Animated.View
      entering={FadeInDown.springify()}
      exiting={FadeOutDown}
      style={[styles.wrap, { bottom: bottomOffset }]}
    >
      <View style={styles.toast} accessibilityRole="alert">
        <Text style={styles.message} numberOfLines={2}>
          {toast.message}
        </Text>
        {toast.undoable ? (
          <Pressable onPress={onUndo} accessibilityRole="button" hitSlop={12}>
            <Text style={styles.undo}>UNDO</Text>
          </Pressable>
        ) : null}
      </View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: space.gutter,
    right: space.gutter,
    /* The strip spans the screen; only the toast itself takes taps. */
    pointerEvents: 'box-none',
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.lg,
    backgroundColor: color.bg.elevated,
    borderRadius: radius.inner,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: color.border.strong,
  },
  message: {
    ...type.subhead,
    color: color.text.primary,
    flex: 1,
  },
  undo: {
    ...type.caption,
    color: color.accent.goal,
  },
})
