import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import Svg, { Line, Path, Rect } from 'react-native-svg';
// Ionicons has no eraser glyph (its nearest, `backspace`, reads as "delete a character"), so this one icon stays MaterialCommunityIcons.
import { DECK_ACCENT, DECK_BORDER, DECK_CARD_BG, DECK_MUTED } from '@/services/deckTheme';
import { BOARD_PEN_COLORS } from '@/services/penColors';
import { SHAPE_KINDS, type ShapeKind } from '@/services/boardShapes';
import { BOARD_BACKGROUNDS, STROKE_WIDTHS, type BoardBackground } from '@/services/whiteboardModel';

/** One Ionicons glyph per shape kind. */
const SHAPE_ICON: Record<ShapeKind, keyof typeof Ionicons.glyphMap> = {
  line: 'remove',
  arrow: 'arrow-forward',
  rect: 'square-outline',
  ellipse: 'ellipse-outline',
  compass: 'locate-outline',
};

/** The ruler and protractor buttons draw themselves (Ionicons has neither), in the button's colour. */
function InstrumentGlyph({ kind, color }: { kind: 'ruler' | 'protractor'; color: string }) {
  return kind === 'ruler' ? (
    <Svg width={24} height={24} viewBox="0 0 24 24">
      <Rect x={2.5} y={8} width={19} height={8} rx={1.5} fill="none" stroke={color} strokeWidth={1.75} />
      {[6, 10, 14, 18].map((x, i) => <Line key={x} x1={x} y1={8} x2={x} y2={i % 2 === 0 ? 12 : 11} stroke={color} strokeWidth={1.5} />)}
    </Svg>
  ) : (
    <Svg width={24} height={24} viewBox="0 0 24 24">
      <Path d="M3 18 A9 9 0 0 1 21 18 Z" fill="none" stroke={color} strokeWidth={1.75} strokeLinejoin="round" />
      <Line x1={12} y1={18} x2={12} y2={13.5} stroke={color} strokeWidth={1.5} />
      <Line x1={12} y1={18} x2={7.5} y2={14} stroke={color} strokeWidth={1.5} />
    </Svg>
  );
}

/** What a touch on the page does: draw, erase (ink and texts), place and edit typed text, draw a shape, or select ink to move and resize it. */
export type BoardTool = 'pen' | 'erase' | 'text' | 'shape' | 'select';

export type BoardToolbarLabels = {
  close: string;
  pen: string;
  eraser: string;
  /** The text tool's button. */
  text: string;
  /** The shapes tool's button, and one name per `SHAPE_KINDS` entry. */
  shapes: string;
  shapeKinds: Record<ShapeKind, string>;
  /** The select tool's button: pick a drawn stroke, move it, resize it by a corner. */
  select: string;
  /** The ruler and protractor toggles. */
  ruler: string;
  protractor: string;
  /** The graph button: opens the equation dialog. */
  graph: string;
  undo: string;
  redo: string;
  clear: string;
  /** One per `BOARD_PEN_COLORS` entry. */
  colors: string[];
  /** One per `STROKE_WIDTHS` entry. */
  widths: string[];
  /** One per `STROKE_WIDTHS` entry: what the same three dots mean while the text tool is on. */
  textSizes: string[];
  backgrounds: Record<BoardBackground, string>;
  prevPage: string;
  nextPage: string;
  addPage: string;
  deletePage: string;
  duplicatePage: string;
  movePageEarlier: string;
  movePageLater: string;
  save: string;
  exportPdf: string;
  shareLink: string;
  shareImage: string;
  solve: string;
  solveNext: string;
  solveHideAll: string;
  solveDelete: string;
};

/**
 * Floating controls for the board: a top bar (close + paper) and a bottom pill
 * (colour, width, pen/eraser, undo, clear, pages, solve, save/export). The solve
 * button (calculator) opens the problem dialog; when the page has a solution a
 * further group appears with next-step, hide-all and delete controls. The top container is `box-none` so
 * the empty gap between its two groups still lets the pen draw underneath.
 */
export function BoardToolbar({
  isRTL, topInset, bottomInset,
  color, onColor, width, onWidth, tool, onTool, shapeKind, onShapeKind,
  rulerOn, onRuler, protractorOn, onProtractor,
  canUndo, onUndo, canRedo, onRedo, hasInk, onClear,
  background, onBackground, onClose, labels,
  pageLabel, canPrevPage, canNextPage, canAddPage, canDeletePage,
  onPrevPage, onNextPage, onAddPage, onDeletePage,
  canDuplicatePage, onDuplicatePage, canMovePageEarlier, canMovePageLater, onMovePage,
  onSave, canSave, saveDirty, saveBusy,
  onExport, canExport, exportBusy, onShare, onShareImage,
  onSolve, canSolve, onGraph, solution,
}: {
  isRTL: boolean;
  topInset: number;
  bottomInset: number;
  color: string;
  onColor: (c: string) => void;
  width: number;
  onWidth: (w: number) => void;
  tool: BoardTool;
  onTool: (tool: BoardTool) => void;
  /** Which shape the shapes tool draws. */
  shapeKind: ShapeKind;
  onShapeKind: (k: ShapeKind) => void;
  /** Whether the ruler / protractor is laid on the page, and a toggle for each. */
  rulerOn: boolean;
  onRuler: () => void;
  protractorOn: boolean;
  onProtractor: () => void;
  canUndo: boolean;
  onUndo: () => void;
  canRedo: boolean;
  onRedo: () => void;
  hasInk: boolean;
  onClear: () => void;
  background: BoardBackground;
  onBackground: (b: BoardBackground) => void;
  onClose: () => void;
  labels: BoardToolbarLabels;
  /** "2 / 5", digits already localised. */
  pageLabel: string;
  canPrevPage: boolean;
  canNextPage: boolean;
  canAddPage: boolean;
  canDeletePage: boolean;
  onPrevPage: () => void;
  onNextPage: () => void;
  onAddPage: () => void;
  onDeletePage: () => void;
  /** A copy of this page right after it. */
  canDuplicatePage: boolean;
  onDuplicatePage: () => void;
  /** Move this page one place earlier (−1) or later (+1) in the board. */
  canMovePageEarlier: boolean;
  canMovePageLater: boolean;
  onMovePage: (by: -1 | 1) => void;
  onSave: () => void;
  /** Enabled only when there is something to save. */
  canSave: boolean;
  /** Draws the icon filled and accented. */
  saveDirty: boolean;
  saveBusy: boolean;
  onExport: () => void;
  onShare: () => void;
  /** Sends the current page as a picture. Given on the web only, where an image can be made without a native module. */
  onShareImage?: () => void;
  /** Enabled only when some page has ink. */
  canExport: boolean;
  exportBusy: boolean;
  onSolve: () => void;
  canSolve: boolean;
  /** Opens the equation dialog. */
  onGraph: () => void;
  /** Present only when the current page has a solution. */
  /** `counter` is "2/5", digits already localised. */
  solution: null | { shown: number; total: number; counter: string; onNext: () => void; onHideAll: () => void; onDelete: () => void };
}) {
  const rowDir = isRTL ? 'row-reverse' : 'row';
  return (
    <>
      <View pointerEvents="box-none" style={[styles.top, { top: topInset + 8, flexDirection: rowDir }]}>
        <Pressable onPress={onClose} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel={labels.close}>
          <Ionicons name="close" size={24} color={DECK_MUTED} />
        </Pressable>
        <View style={[styles.chips, { flexDirection: rowDir }]}>
          {BOARD_BACKGROUNDS.map(b => (
            <Pressable
              key={b}
              onPress={() => onBackground(b)}
              accessibilityRole="button"
              aria-selected={b === background}
              style={[styles.chip, b === background && styles.chipOn]}
            >
              <Text style={[styles.chipText, b === background && { color: DECK_ACCENT }, { fontFamily: 'Almarai_400Regular' }]}>
                {labels.backgrounds[b]}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      {/* Wrapping happens BETWEEN these groups, never inside one. There are no
          dividers on purpose: a divider between wrapping groups can end up
          dangling at the end of a row. */}
      <View style={[styles.palette, { bottom: bottomInset + 12 }]}>
        <View style={styles.group}>
          {BOARD_PEN_COLORS.map((c, i) => (
            <Pressable
              key={c}
              // A colour is for the pen or for text; picking one while erasing or selecting goes back to the pen.
              onPress={() => { onColor(c); if (tool === 'erase' || tool === 'select') onTool('pen'); }}
              accessibilityRole="button"
              accessibilityLabel={labels.colors[i]}
              aria-selected={tool !== 'erase' && tool !== 'select' && c === color}
              style={styles.touch}
            >
              <View style={[styles.swatch, { backgroundColor: c }, tool !== 'erase' && tool !== 'select' && c === color && styles.swatchOn]} />
            </Pressable>
          ))}
        </View>
        <View style={styles.group}>
          {STROKE_WIDTHS.map((w, i) => (
            <Pressable
              key={w}
              onPress={() => onWidth(w)}
              accessibilityRole="button"
              accessibilityLabel={tool === 'text' ? labels.textSizes[i] : labels.widths[i]}
              aria-selected={w === width}
              style={styles.widthSlot}
            >
              <View style={{ width: w + 6, height: w + 6, borderRadius: (w + 6) / 2, backgroundColor: w === width ? DECK_ACCENT : DECK_MUTED }} />
            </Pressable>
          ))}
        </View>
        <View style={styles.group}>
          <Pressable onPress={() => onTool('pen')} accessibilityRole="button" accessibilityLabel={labels.pen} aria-selected={tool === 'pen'} style={styles.touch}>
            <Ionicons name={tool === 'pen' ? 'brush' : 'brush-outline'} size={20} color={tool === 'pen' ? DECK_ACCENT : DECK_MUTED} />
          </Pressable>
          <Pressable onPress={() => onTool('erase')} accessibilityRole="button" accessibilityLabel={labels.eraser} aria-selected={tool === 'erase'} style={styles.touch}>
            <MaterialCommunityIcons name="eraser" size={20} color={tool === 'erase' ? DECK_ACCENT : DECK_MUTED} />
          </Pressable>
          <Pressable onPress={() => onTool('text')} accessibilityRole="button" accessibilityLabel={labels.text} aria-selected={tool === 'text'} style={styles.touch}>
            <Ionicons name={tool === 'text' ? 'text' : 'text-outline'} size={20} color={tool === 'text' ? DECK_ACCENT : DECK_MUTED} />
          </Pressable>
          <Pressable onPress={() => onTool('shape')} accessibilityRole="button" accessibilityLabel={labels.shapes} aria-selected={tool === 'shape'} style={styles.touch}>
            <Ionicons name={tool === 'shape' ? 'shapes' : 'shapes-outline'} size={20} color={tool === 'shape' ? DECK_ACCENT : DECK_MUTED} />
          </Pressable>
          <Pressable onPress={() => onTool('select')} accessibilityRole="button" accessibilityLabel={labels.select} aria-selected={tool === 'select'} style={styles.touch}>
            <Ionicons name={tool === 'select' ? 'move' : 'move-outline'} size={20} color={tool === 'select' ? DECK_ACCENT : DECK_MUTED} />
          </Pressable>
        </View>
        <View style={styles.group}>
          <Pressable onPress={onRuler} accessibilityRole="button" accessibilityLabel={labels.ruler} aria-pressed={rulerOn} style={styles.touch}>
            <InstrumentGlyph kind="ruler" color={rulerOn ? DECK_ACCENT : DECK_MUTED} />
          </Pressable>
          <Pressable onPress={onProtractor} accessibilityRole="button" accessibilityLabel={labels.protractor} aria-pressed={protractorOn} style={styles.touch}>
            <InstrumentGlyph kind="protractor" color={protractorOn ? DECK_ACCENT : DECK_MUTED} />
          </Pressable>
        </View>
        {tool === 'shape' ? (
          <View style={styles.group}>
            {SHAPE_KINDS.map(k => (
              <Pressable
                key={k}
                onPress={() => onShapeKind(k)}
                accessibilityRole="button"
                accessibilityLabel={labels.shapeKinds[k]}
                aria-selected={k === shapeKind}
                style={styles.touch}
              >
                <Ionicons name={SHAPE_ICON[k]} size={20} color={k === shapeKind ? DECK_ACCENT : DECK_MUTED} />
              </Pressable>
            ))}
          </View>
        ) : null}
        <View style={styles.group}>
          <Pressable onPress={onUndo} disabled={!canUndo} accessibilityRole="button" accessibilityLabel={labels.undo} style={[styles.touch, { opacity: canUndo ? 1 : 0.35 }]}>
            <Ionicons name="arrow-undo-outline" size={20} color={DECK_MUTED} />
          </Pressable>
          <Pressable onPress={onRedo} disabled={!canRedo} accessibilityRole="button" accessibilityLabel={labels.redo} style={[styles.touch, { opacity: canRedo ? 1 : 0.35 }]}>
            <Ionicons name="arrow-redo-outline" size={20} color={DECK_MUTED} />
          </Pressable>
          <Pressable onPress={onClear} disabled={!hasInk} accessibilityRole="button" accessibilityLabel={labels.clear} style={[styles.touch, { opacity: hasInk ? 1 : 0.35 }]}>
            <Ionicons name="trash-outline" size={20} color={DECK_MUTED} />
          </Pressable>
        </View>
        <View style={[styles.group, styles.pageGroup, { flexDirection: rowDir }]}>
          <Pressable onPress={onPrevPage} disabled={!canPrevPage} accessibilityRole="button" accessibilityLabel={labels.prevPage} style={[styles.touch, { opacity: canPrevPage ? 1 : 0.35 }]}>
            <Ionicons name={isRTL ? 'chevron-forward' : 'chevron-back'} size={20} color={DECK_MUTED} />
          </Pressable>
          <Text style={[styles.pageLabel, { fontFamily: 'Almarai_400Regular' }]}>{pageLabel}</Text>
          <Pressable onPress={onNextPage} disabled={!canNextPage} accessibilityRole="button" accessibilityLabel={labels.nextPage} style={[styles.touch, { opacity: canNextPage ? 1 : 0.35 }]}>
            <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={20} color={DECK_MUTED} />
          </Pressable>
          <Pressable onPress={onAddPage} disabled={!canAddPage} accessibilityRole="button" accessibilityLabel={labels.addPage} style={[styles.touch, { opacity: canAddPage ? 1 : 0.35 }]}>
            <Ionicons name="add-circle-outline" size={24} color={DECK_MUTED} />
          </Pressable>
          <Pressable onPress={onDeletePage} disabled={!canDeletePage} accessibilityRole="button" accessibilityLabel={labels.deletePage} style={[styles.touch, { opacity: canDeletePage ? 1 : 0.35 }]}>
            <Ionicons name="remove-circle-outline" size={24} color={DECK_MUTED} />
          </Pressable>
          <Pressable onPress={onDuplicatePage} disabled={!canDuplicatePage} accessibilityRole="button" accessibilityLabel={labels.duplicatePage} style={[styles.touch, { opacity: canDuplicatePage ? 1 : 0.35 }]}>
            <Ionicons name="copy-outline" size={20} color={DECK_MUTED} />
          </Pressable>
          <Pressable onPress={() => onMovePage(-1)} disabled={!canMovePageEarlier} accessibilityRole="button" accessibilityLabel={labels.movePageEarlier} style={[styles.touch, { opacity: canMovePageEarlier ? 1 : 0.35 }]}>
            <Ionicons name={isRTL ? 'arrow-forward-circle-outline' : 'arrow-back-circle-outline'} size={20} color={DECK_MUTED} />
          </Pressable>
          <Pressable onPress={() => onMovePage(1)} disabled={!canMovePageLater} accessibilityRole="button" accessibilityLabel={labels.movePageLater} style={[styles.touch, { opacity: canMovePageLater ? 1 : 0.35 }]}>
            <Ionicons name={isRTL ? 'arrow-back-circle-outline' : 'arrow-forward-circle-outline'} size={20} color={DECK_MUTED} />
          </Pressable>
        </View>
        {solution ? (
          <View style={[styles.group, { flexDirection: rowDir }]}>
            <Pressable
              onPress={solution.onNext}
              disabled={solution.shown >= solution.total}
              accessibilityRole="button"
              accessibilityLabel={labels.solveNext}
              style={[styles.touch, { opacity: solution.shown >= solution.total ? 0.35 : 1 }]}
            >
              <Ionicons name="chevron-down-circle-outline" size={24} color={DECK_ACCENT} />
            </Pressable>
            <Text style={[styles.pageLabel, { fontFamily: 'Almarai_400Regular', minWidth: 28 }]}>
              {solution.counter}
            </Text>
            <Pressable
              onPress={solution.onHideAll}
              disabled={solution.shown === 0}
              accessibilityRole="button"
              accessibilityLabel={labels.solveHideAll}
              style={[styles.touch, { opacity: solution.shown === 0 ? 0.35 : 1 }]}
            >
              <Ionicons name="eye-off-outline" size={20} color={DECK_MUTED} />
            </Pressable>
            <Pressable onPress={solution.onDelete} accessibilityRole="button" accessibilityLabel={labels.solveDelete} style={styles.touch}>
              <Ionicons name="trash-bin-outline" size={20} color={DECK_MUTED} />
            </Pressable>
          </View>
        ) : null}
        <View style={styles.group}>
          <Pressable
            onPress={onSolve}
            disabled={!canSolve}
            accessibilityRole="button"
            accessibilityLabel={labels.solve}
            style={[styles.touch, { opacity: canSolve ? 1 : 0.35 }]}
          >
            <Ionicons name="calculator-outline" size={20} color={DECK_MUTED} />
          </Pressable>
          <Pressable
            onPress={onGraph}
            accessibilityRole="button"
            accessibilityLabel={labels.graph}
            style={styles.touch}
          >
            <Ionicons name="trending-up-outline" size={20} color={DECK_MUTED} />
          </Pressable>
          <Pressable
            onPress={onSave}
            disabled={!canSave || saveBusy}
            accessibilityRole="button"
            accessibilityLabel={labels.save}
            style={[styles.touch, { opacity: canSave && !saveBusy ? 1 : 0.35 }]}
          >
            <Ionicons name={saveDirty ? 'save' : 'save-outline'} size={20} color={saveDirty ? DECK_ACCENT : DECK_MUTED} />
          </Pressable>
          <Pressable
            onPress={onExport}
            disabled={!canExport || exportBusy}
            accessibilityRole="button"
            accessibilityLabel={labels.exportPdf}
            style={[styles.touch, { opacity: canExport && !exportBusy ? 1 : 0.35 }]}
          >
            <Ionicons name="document-outline" size={20} color={DECK_MUTED} />
          </Pressable>
          <Pressable onPress={onShare} accessibilityRole="button" accessibilityLabel={labels.shareLink} style={styles.touch}>
            <Ionicons name="link-outline" size={20} color={DECK_MUTED} />
          </Pressable>
          {onShareImage ? (
            <Pressable onPress={onShareImage} disabled={!canExport} accessibilityRole="button" accessibilityLabel={labels.shareImage} style={[styles.touch, { opacity: canExport ? 1 : 0.35 }]}>
              <Ionicons name="image-outline" size={20} color={DECK_MUTED} />
            </Pressable>
          ) : null}
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  top: { position: 'absolute', left: 12, right: 12, justifyContent: 'space-between', alignItems: 'center' },
  iconBtn: {
    width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center',
    backgroundColor: DECK_CARD_BG, borderWidth: 1, borderColor: DECK_BORDER,
  },
  chips: {
    gap: 6, padding: 4, borderRadius: 20,
    backgroundColor: DECK_CARD_BG, borderWidth: 1, borderColor: DECK_BORDER,
  },
  chip: { paddingHorizontal: 12, minHeight: 36, justifyContent: 'center', borderRadius: 16, borderWidth: 1, borderColor: 'transparent' },
  chipOn: { borderColor: DECK_ACCENT + '50', backgroundColor: DECK_ACCENT + '12' },
  chipText: { fontSize: 13, color: DECK_MUTED },
  palette: {
    position: 'absolute', alignSelf: 'center', maxWidth: '96%',
    flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', columnGap: 22, rowGap: 10,
    paddingHorizontal: 16, paddingVertical: 10, borderRadius: 24,
    backgroundColor: DECK_CARD_BG, borderWidth: 1, borderColor: DECK_BORDER,
  },
  swatch: { width: 24, height: 24, borderRadius: 12 },
  swatchOn: { borderWidth: 3, borderColor: DECK_BORDER, transform: [{ scale: 1.2 }] },
  widthSlot: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  group: { flexDirection: 'row', alignItems: 'center', gap: 0 },
  /** A 44-point target around a 20-point icon (or a 24-point colour dot): every button on the bar. */
  touch: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  pageGroup: { gap: 0 },
  pageLabel: { fontSize: 13, color: DECK_MUTED, minWidth: 40, textAlign: 'center' },
});
