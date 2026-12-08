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

/** Every button is a 44-point target; the colour dot inside a swatch is smaller. */
const TARGET = 44;

/**
 * What can be done to the picked drawings: copy them, delete them, give them another colour. It floats
 * under the top bar, shown only while the select tool has something picked, and its buttons act through
 * the canvas (`PenCanvasHandle`), which keeps the pick across a recolour or a copy. Two rows, so seven
 * swatches fit a 360-point phone at full target size. The wrapper is `box-none` so the page beside it
 * still takes touches.
 */
export function SelectionBar({ isRTL, top, color, onColor, onDuplicate, onRemove, labels }: {
  isRTL: boolean;
  top: number;
  /** The colour every picked stroke shares (so its swatch shows as chosen), or null when they differ. */
  color: string | null;
  onColor: (c: string) => void;
  onDuplicate: () => void;
  onRemove: () => void;
  labels: SelectionBarLabels;
}) {
  const rowDir = isRTL ? 'row-reverse' : 'row';
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { top }]}>
      <View style={styles.bar}>
        <View style={[styles.row, { flexDirection: rowDir }]}>
          <Pressable onPress={onDuplicate} accessibilityRole="button" accessibilityLabel={labels.duplicate} style={styles.target}>
            <Ionicons name="copy-outline" size={20} color={DECK_MUTED} />
          </Pressable>
          <Pressable onPress={onRemove} accessibilityRole="button" accessibilityLabel={labels.remove} style={styles.target}>
            <Ionicons name="trash-outline" size={20} color={DECK_MUTED} />
          </Pressable>
        </View>
        <View style={[styles.row, { flexDirection: rowDir }]}>
          {BOARD_PEN_COLORS.map((c, i) => (
            <Pressable
              key={c}
              onPress={() => onColor(c)}
              accessibilityRole="button"
              accessibilityLabel={labels.colors[i]}
              aria-selected={c === color}
              style={styles.target}
            >
              <View style={[styles.swatch, { backgroundColor: c }, c === color && styles.swatchOn]} />
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  bar: {
    alignItems: 'center', paddingHorizontal: SPACE.sm, paddingVertical: SPACE.xs,
    borderRadius: RADIUS.xl, backgroundColor: DECK_CARD_BG, borderWidth: 1, borderColor: DECK_BORDER,
  },
  row: { alignItems: 'center', justifyContent: 'center' },
  target: { width: TARGET, height: TARGET, alignItems: 'center', justifyContent: 'center' },
  swatch: { width: 28, height: 28, borderRadius: RADIUS.pill, borderWidth: 2, borderColor: 'transparent' },
  swatchOn: { borderColor: DECK_MUTED },
});
