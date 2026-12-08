import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { RADIUS, SPACE } from '@/constants/theme';
import { DECK_BORDER, DECK_CARD_BG, DECK_MUTED } from '@/services/deckTheme';
import { BOARD_PEN_COLORS } from '@/services/penColors';

export type SelectionBarLabels = {
  duplicate: string;
  remove: string;
  /** One per `BOARD_PEN_COLORS` entry. */
  colors: string[];
};

/**
 * What can be done to the picked drawing: copy it, delete it, give it another colour. It floats under the
 * top bar, shown only while the select tool has something picked, and its buttons act through the canvas
 * (`PenCanvasHandle`), which keeps the pick across a recolour or a copy. The wrapper is `box-none` so the
 * page beside it still takes touches.
 */
export function SelectionBar({ isRTL, top, color, onColor, onDuplicate, onRemove, labels }: {
  isRTL: boolean;
  top: number;
  /** The picked stroke's colour, so its swatch shows as chosen. */
  color: string;
  onColor: (c: string) => void;
  onDuplicate: () => void;
  onRemove: () => void;
  labels: SelectionBarLabels;
}) {
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { top }]}>
      <View style={[styles.bar, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <Pressable onPress={onDuplicate} hitSlop={6} accessibilityRole="button" accessibilityLabel={labels.duplicate}>
          <Ionicons name="copy-outline" size={20} color={DECK_MUTED} />
        </Pressable>
        <Pressable onPress={onRemove} hitSlop={6} accessibilityRole="button" accessibilityLabel={labels.remove}>
          <Ionicons name="trash-outline" size={20} color={DECK_MUTED} />
        </Pressable>
        <View style={styles.divider} />
        {BOARD_PEN_COLORS.map((c, i) => (
          <Pressable
            key={c}
            onPress={() => onColor(c)}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel={labels.colors[i]}
            aria-selected={c === color}
            style={[styles.swatch, { backgroundColor: c }, c === color && styles.swatchOn]}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  bar: {
    alignItems: 'center', gap: SPACE.md, paddingHorizontal: SPACE.lg, paddingVertical: SPACE.sm,
    borderRadius: RADIUS.xl, backgroundColor: DECK_CARD_BG, borderWidth: 1, borderColor: DECK_BORDER,
  },
  divider: { width: 1, height: 20, backgroundColor: DECK_BORDER },
  swatch: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: 'transparent' },
  swatchOn: { borderColor: DECK_MUTED },
});
