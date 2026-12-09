import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Rect } from 'react-native-svg';
import { RADIUS, SPACE } from '@/constants/theme';
import { DECK_BORDER, DECK_CARD_BG, DECK_MUTED } from '@/services/deckTheme';
import { BOARD_PEN_COLORS } from '@/services/penColors';
import { ALIGN_MODES, type AlignMode, type DistributeAxis } from '@/services/boardInk';

export type SelectionBarLabels = {
  duplicate: string;
  remove: string;
  /** One per `BOARD_PEN_COLORS` entry. */
  colors: string[];
  /** One per `ALIGN_MODES` entry: «align left»… */
  align: Record<AlignMode, string>;
  distributeH: string;
  distributeV: string;
};

/**
 * What each arrange button draws, in a 24 grid: bars [x, y, w, h] and the guide line(s) they are lined
 * up against. Drawn in SVG, not with absolutely placed views, so a right-to-left layout cannot mirror a
 * button that means "left" on the page.
 */
const ARRANGE_ICONS: Record<AlignMode | 'distributeH' | 'distributeV', { guide: number[][]; bars: number[][] }> = {
  left: { guide: [[3, 3, 2, 18]], bars: [[7, 6, 13, 4], [7, 14, 8, 4]] },
  centerX: { guide: [[11, 3, 2, 18]], bars: [[5, 6, 14, 4], [8, 14, 8, 4]] },
  right: { guide: [[19, 3, 2, 18]], bars: [[4, 6, 13, 4], [9, 14, 8, 4]] },
  top: { guide: [[3, 3, 18, 2]], bars: [[6, 7, 4, 13], [14, 7, 4, 8]] },
  middle: { guide: [[3, 11, 18, 2]], bars: [[6, 5, 4, 14], [14, 8, 4, 8]] },
  bottom: { guide: [[3, 19, 18, 2]], bars: [[6, 4, 4, 13], [14, 9, 4, 8]] },
  distributeH: { guide: [[3, 3, 2, 18], [19, 3, 2, 18]], bars: [[9, 6, 6, 12]] },
  distributeV: { guide: [[3, 3, 18, 2], [3, 19, 18, 2]], bars: [[6, 9, 12, 6]] },
};

function ArrangeGlyph({ kind, color }: { kind: keyof typeof ARRANGE_ICONS; color: string }) {
  const { guide, bars } = ARRANGE_ICONS[kind];
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24">
      {guide.map(([x, y, w, h], i) => <Rect key={`g${i}`} x={x} y={y} width={w} height={h} rx={1} fill={color} />)}
      {bars.map(([x, y, w, h], i) => <Rect key={`b${i}`} x={x} y={y} width={w} height={h} rx={1.5} fill={color} fillOpacity={0.55} stroke={color} strokeWidth={1.5} />)}
    </Svg>
  );
}

/** Every button is a 44-point target; the colour dot inside a swatch is smaller. */
const TARGET = 44;

/**
 * What can be done to the picked drawings: copy them, delete them, give them another colour. It floats
 * under the top bar, shown only while the select tool has something picked, and its buttons act through
 * the canvas (`PenCanvasHandle`), which keeps the pick across a recolour or a copy. Two rows, so seven
 * swatches fit a 360-point phone at full target size. The wrapper is `box-none` so the page beside it
 * still takes touches.
 */
export function SelectionBar({ isRTL, top, count, color, onColor, onDuplicate, onRemove, onAlign, onDistribute, labels }: {
  isRTL: boolean;
  top: number;
  /** How many things are picked: aligning needs two, spacing evenly needs three. */
  count: number;
  /** The colour every picked stroke shares (so its swatch shows as chosen), or null when they differ. */
  color: string | null;
  onColor: (c: string) => void;
  onDuplicate: () => void;
  onRemove: () => void;
  onAlign: (mode: AlignMode) => void;
  onDistribute: (axis: DistributeAxis) => void;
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
          {count >= 3 ? (
            <>
              <Pressable onPress={() => onDistribute('h')} accessibilityRole="button" accessibilityLabel={labels.distributeH} style={styles.target}>
                <ArrangeGlyph kind="distributeH" color={DECK_MUTED} />
              </Pressable>
              <Pressable onPress={() => onDistribute('v')} accessibilityRole="button" accessibilityLabel={labels.distributeV} style={styles.target}>
                <ArrangeGlyph kind="distributeV" color={DECK_MUTED} />
              </Pressable>
            </>
          ) : null}
        </View>
        {count >= 2 ? (
          <View style={[styles.row, { flexDirection: rowDir }]}>
            {ALIGN_MODES.map(m => (
              <Pressable key={m} onPress={() => onAlign(m)} accessibilityRole="button" accessibilityLabel={labels.align[m]} style={styles.target}>
                <ArrangeGlyph kind={m} color={DECK_MUTED} />
              </Pressable>
            ))}
          </View>
        ) : null}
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
