/**
 * A card's look (Iqrra design handoff, 2026-12-08): the card colour (a tonal step
 * off the page) at radius 16, outlined by a 1px `colors.border` hairline, with no
 * shadow, in light and dark alike. Only `level="raised"` — what floats above the page
 * (the What's New dialog, the tour card) — keeps a soft shadow, in light mode on
 * Android 9+ and iOS/web; in dark mode, and on older Android (React Native draws no
 * outset `boxShadow` below API 28), it is outlined too. Use `useSurface()` in a
 * Pressable's style array, and `<Surface>` for a plain container.
 *
 * Two traps:
 * - Remove the card's own `borderWidth: 1` when it takes this: the surface sets
 *   both the width and the colour, and a second width only fights it.
 * - Do not put `overflow: 'hidden'` on a `raised` surface: iOS clips a view's own
 *   shadow to its bounds. Round the child that needs clipping instead.
 */
import React from 'react';
import { Platform, View, type ViewProps, type ViewStyle } from 'react-native';
import { scheme } from '@/constants/colors';
import { ELEVATION, RADIUS, type Elevation } from '@/constants/theme';
import { useColors } from '@/hooks/useColors';

// React Native draws no outset boxShadow on Android below API 28 (9), so a card there keeps its border.
const SHADOWS_DRAW = !(Platform.OS === 'android' && Number(Platform.Version) < 28);

export function useSurface(level: Elevation = 'card'): ViewStyle {
  const colors = useColors();
  const shadowed = level === 'raised' && scheme !== 'dark' && SHADOWS_DRAW;
  return !shadowed
    ? { backgroundColor: colors.card, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: colors.border }
    : { backgroundColor: colors.card, borderRadius: RADIUS.lg, boxShadow: ELEVATION.raised };
}

export function Surface({ level, style, ...rest }: ViewProps & { level?: Elevation }) {
  const surface = useSurface(level);
  return <View {...rest} style={[surface, style]} />;
}
