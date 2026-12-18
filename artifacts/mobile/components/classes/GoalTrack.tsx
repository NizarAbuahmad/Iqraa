/**
 * The bar «هدف الصف» draws for a teacher and for a student: a track, a fill to the class's percentage and a thin
 * mark at the target. It fills from the reading side (right in Arabic, left in English). The percentage is
 * clamped to 0–100 here because the server's number is not range-checked on the device. The track is an inner
 * view with `overflow: 'hidden'`, never the card, so a card's shadow is not clipped.
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { RADIUS } from '@/constants/theme';
import { readableOn } from '@/services/readableColor';

export function clampPercent(p: number | null | undefined): number {
  if (typeof p !== 'number' || !Number.isFinite(p)) return 0;
  return Math.max(0, Math.min(100, p));
}

export function GoalTrack({ percent, target, height = 10 }: { percent: number | null; target: number; height?: number }) {
  const colors = useColors();
  const { isRTL } = useLanguage();
  const pct = clampPercent(percent);
  const goal = clampPercent(target);
  const side = isRTL ? 'right' : 'left';
  const fill = readableOn(colors.primary, colors.border, 3);
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      aria-hidden
      style={[styles.track, { height, borderRadius: RADIUS.pill, backgroundColor: colors.border }]}
    >
      <View style={[styles.fill, { [side]: 0, width: `${pct}%`, backgroundColor: fill, borderRadius: RADIUS.pill }]} />
      {/* The mark sits just inside the target, so a 100% target is not clipped by the track. */}
      <View
        style={[
          styles.mark,
          { [side]: `${goal}%`, transform: [{ translateX: isRTL ? 2 : -2 }], backgroundColor: colors.foreground },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { overflow: 'hidden', width: '100%' },
  fill: { position: 'absolute', top: 0, bottom: 0 },
  mark: { position: 'absolute', top: 0, bottom: 0, width: 2 },
});
