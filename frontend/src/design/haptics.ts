import * as Haptics from 'expo-haptics'

/**
 * Haptic map. SPEC.md § Design system.
 *
 * Feature code calls these by intent, never expo-haptics directly, so the
 * mapping stays in one place and stays consistent.
 *
 * All are fire-and-forget. Failures are swallowed: a missing haptic must
 * never break an interaction (simulator, or a device with haptics disabled).
 */

const swallow = (p: Promise<unknown>) => {
  void p.catch(() => {})
}

export const haptic = {
  /** Day tap, filter change, drag pickup. */
  select: () => swallow(Haptics.selectionAsync()),

  /** Drag snapped to a valid slot. */
  snap: () => swallow(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),

  /** Resolution option chosen. */
  commit: () => swallow(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),

  /** Session marked complete. */
  success: () =>
    swallow(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),

  /** Dropped on an invalid slot. */
  reject: () =>
    swallow(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
}
