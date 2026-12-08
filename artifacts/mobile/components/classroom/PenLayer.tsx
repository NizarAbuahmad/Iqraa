import React, { forwardRef, memo, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { PanResponder, Platform, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Polyline, Rect } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { appendInkPoint, scaleInkPoints } from '@/services/penInk';
import { isShapeBigEnough, shapePoints, type InkPoint, type ShapeKind } from '@/services/boardShapes';
import {
  boxFromPoints,
  clampMove,
  duplicateStrokesAt,
  handleAt,
  hitStrokeIndex,
  moveStroke,
  recolorStrokesAt,
  removeStrokesAt,
  resizeBox,
  scaleStroke,
  selectionBox,
  strokeBox,
  strokesInBox,
  unionBox,
  type Box,
  type Handle,
} from '@/services/boardTransform';
import { DECK_ACCENT, DECK_BORDER, DECK_CARD_BG, DECK_MUTED } from '@/services/deckTheme';
import { PEN_COLORS } from '@/services/penColors';
import { DEFAULT_STROKE_WIDTH, ERASER_RADIUS, eraseAlong, eraseAt, strokeHit, type Stroke } from '@/services/whiteboardModel';

/** How far from a stroke a touch still selects it, and from a corner still grabs its handle (screen pixels). */
const SELECT_REACH_PX = 12;
const HANDLE_REACH_PX = 22;
/** A move or resize smaller than this (stored units, about 1.5 px on a 1280 page) is a tap, not an edit. */
const EDIT_SLOP = 0.0012;
/** A rubber band smaller than this on both sides (stored units, about 5 px on a 1280 page) was a tap on empty page: it picks nothing. */
const BAND_MIN = 0.004;

// Ink over a projected slide — the teacher circles a term, underlines a step,
// sketches a quick arrow. The slide pen stays deliberately simple: three
// colours, undo, clear, nothing saved. The full board (eraser, widths, grid)
// is `app/ai-tools/whiteboard.tsx`, which drives this same canvas.

/**
 * `points` are fractions of the canvas width, not pixels (`services/penInk.ts`),
 * so a stroke follows the slide when the stage is resized instead of staying
 * where it was drawn. `width`, when present, is in width units: slide strokes
 * keep pixel widths (`strokeScale` 1), board strokes are in canvas units of the
 * 1280x720 page and are multiplied by `strokeScale` to get pixels.
 */
export type { Stroke };

// The colour lists live in services/penColors.ts (pure, so a test can load them).
export { PEN_COLORS };

/**
 * Committed strokes, drawn at the canvas's current width. Memoised so a
 * touch-move that only changes the draft never re-renders them.
 */
const StrokeLines = memo(function StrokeLines({ strokes, canvasW, strokeScale }: { strokes: Stroke[]; canvasW: number; strokeScale: number }) {
  return (
    <>
      {strokes.map((s, i) => (
        <Polyline
          key={i}
          points={scaleInkPoints(s.points, canvasW)}
          fill="none"
          stroke={s.color}
          strokeWidth={(s.width ?? DEFAULT_STROKE_WIDTH) * strokeScale}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </>
  );
});

/**
 * Transparent drawing surface. Sits inside the slide's ScrollView content so
 * ink scrolls with what it marks. When `active` is false it neither draws nor
 * takes touches, so reveal buttons under the ink still work.
 *
 * The stroke being drawn (or the list left after erasing) lives in this
 * component while the finger is down and is handed to `onChange` once, on
 * release — so a long board does not rebuild every polyline on every touch event.
 */
/** What the board's selection bar can do to the picked stroke. Each is one history step, like any edit. */
export type PenCanvasHandle = {
  /** Recolour the picked strokes; they stay picked. */
  recolor: (color: string) => void;
  /** Add copies on top, nudged aside together, and pick the copies. */
  duplicate: () => void;
  /** Remove the picked strokes. */
  remove: () => void;
};

export const PenCanvas = forwardRef<PenCanvasHandle, {
  strokes: Stroke[];
  color: string;
  active: boolean;
  onChange: (next: Stroke[]) => void;
  /** Stroke width in width units (pixels when `strokeScale` is 1). Slides leave this alone. */
  width?: number;
  /** Touches remove strokes instead of drawing. */
  erase?: boolean;
  /** Drag out this shape instead of drawing freehand (a stroke like any other once released). */
  shape?: ShapeKind | null;
  /**
   * Touches select a stroke, or drag a band over empty page to select several; the picked ones move
   * together, or resize together by a corner handle of their shared box (one history step per edit).
   */
  select?: boolean;
  /**
   * Pixels per width unit. The board passes its stage's scale so a stroke keeps
   * its thickness relative to the PAGE on every screen; slides leave it at 1.
   */
  strokeScale?: number;
  /** Told which strokes are picked (their indices, ascending), empty when none. Lets the screen show actions for them. */
  onSelect?: (indices: readonly number[]) => void;
}>(function PenCanvas({ strokes, color, active, onChange, width = DEFAULT_STROKE_WIDTH, erase = false, shape = null, select = false, strokeScale = 1, onSelect }, ref) {
  // The canvas follows the slide's content box, so its width changes with the
  // stage. Strokes are stored relative to it and drawn at whatever it is now.
  const [canvasW, setCanvasW] = useState(0);
  // PanResponder is built once; read the latest props through a ref.
  const latest = useRef({ strokes, color, width, erase, shape, select, onChange, canvasW, strokeScale });
  latest.current = { strokes, color, width, erase, shape, select, onChange, canvasW, strokeScale };

  const [draft, setDraft] = useState<Stroke | null>(null);
  const [erased, setErased] = useState<Stroke[] | null>(null);
  const draftRef = useRef<Stroke | null>(null);
  const erasedRef = useRef<Stroke[] | null>(null);
  /** The committed strokes at the moment the finger went down — the identity reference for "erased nothing". */
  const base = useRef<Stroke[]>([]);
  /** Where the eraser was last applied (in stored units), so a fast drag is swept rather than sampled. */
  const lastErase = useRef<{ x: number; y: number } | null>(null);
  /** While a shape is being dragged out: where it started and where the finger is now (stored units). */
  const shapeDrag = useRef<{ kind: ShapeKind; from: InkPoint; to: InkPoint } | null>(null);

  // The select tool: which strokes are picked, and the edit in progress (a move, a corner dragged, or a band).
  const [selected, setSelected] = useState<number[]>([]);
  const [preview, setPreview] = useState<{ at: number[]; strokes: Stroke[] } | null>(null);
  const [band, setBand] = useState<Box | null>(null);
  const selectedRef = useRef<number[]>([]);
  const previewRef = useRef<{ at: number[]; strokes: Stroke[] } | null>(null);
  const bandRef = useRef<Box | null>(null);
  const editRef = useRef<
    | { kind: 'move'; box: Box; from: InkPoint; at: number[]; strokes: Stroke[] }
    | { kind: 'resize'; handle: Handle; box: Box; at: number[]; strokes: Stroke[] }
    | { kind: 'band'; from: InkPoint }
    | null
  >(null);
  const pick = (next: number[]) => {
    selectedRef.current = next;
    setSelected(next);
  };
  /** The list this canvas last committed itself: a selection survives its own edit, but not an undo, a clear or another page. */
  const ownCommit = useRef<Stroke[] | null>(null);
  useEffect(() => {
    if (strokes === ownCommit.current) return;
    ownCommit.current = null;
    pick([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [strokes]);
  useEffect(() => {
    if (select) return;
    pick([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [select]);
  useEffect(() => {
    onSelect?.(select ? selected : []);
    // `onSelect` is read when the pick changes, not a reason to report again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, select]);

  useImperativeHandle(ref, () => ({
    recolor: c => {
      const { strokes: cur, onChange: commit } = latest.current;
      const next = recolorStrokesAt(cur, selectedRef.current, c);
      if (next === cur) return;
      ownCommit.current = next as Stroke[];
      commit(next as Stroke[]);
    },
    duplicate: () => {
      const { strokes: cur, onChange: commit } = latest.current;
      const r = duplicateStrokesAt(cur, selectedRef.current);
      if (r.strokes === cur) return;
      ownCommit.current = r.strokes as Stroke[];
      pick(r.picked);
      commit(r.strokes as Stroke[]);
    },
    remove: () => {
      const { strokes: cur, onChange: commit } = latest.current;
      const next = removeStrokesAt(cur, selectedRef.current);
      if (next === cur) return;
      // Not an own commit: the pick goes with the strokes.
      pick([]);
      commit(next as Stroke[]);
    },
  }), []);

  const responder = useMemo(() => {
    const finish = () => {
      const d = draftRef.current;
      const e = erasedRef.current;
      const sh = shapeDrag.current;
      shapeDrag.current = null;
      draftRef.current = null;
      erasedRef.current = null;
      lastErase.current = null;
      setDraft(null);
      setErased(null);
      // The select tool: an edit becomes one history step, unless it barely moved or the list changed under it.
      const edit = editRef.current;
      const shown = previewRef.current;
      const drawn = bandRef.current;
      editRef.current = null;
      previewRef.current = null;
      bandRef.current = null;
      setPreview(null);
      setBand(null);
      if (edit) {
        const { onChange: commit, strokes: current } = latest.current;
        if (edit.kind === 'band') {
          // A band picks what it touches; a tap on empty page (a band that never grew) picks nothing.
          const big = !!drawn && (drawn.maxX - drawn.minX > BAND_MIN || drawn.maxY - drawn.minY > BAND_MIN);
          pick(big ? strokesInBox(current, drawn!) : []);
          return;
        }
        const before = edit.box;
        const after = shown ? unionBox(shown.strokes.map(strokeBox).filter((b): b is Box => b !== null)) : null;
        const changed =
          !!after &&
          Math.max(
            Math.abs(after.minX - before.minX),
            Math.abs(after.minY - before.minY),
            Math.abs(after.maxX - before.maxX),
            Math.abs(after.maxY - before.maxY),
          ) > EDIT_SLOP;
        if (shown && changed && current === base.current && edit.at.every((i, k) => current[i] === edit.strokes[k])) {
          const next = current.map((st, j) => {
            const k = edit.at.indexOf(j);
            return k >= 0 ? shown.strokes[k]! : st;
          });
          ownCommit.current = next;
          commit(next);
        }
        return;
      }
      // Commit against the LATEST strokes, not the pen-down snapshot: an undo or
      // a clear during the gesture must not be overwritten by the old list.
      const { onChange: set, strokes: now } = latest.current;
      // A shape the finger barely moved for was a tap: nothing is drawn.
      if (d && sh && !isShapeBigEnough(sh.from, sh.to)) return;
      if (d) set([...now, d]);
      else if (e && e !== base.current && now === base.current) set(e); // only if the list did not change under the gesture
    };

    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: ev => {
        const { locationX: x, locationY: y } = ev.nativeEvent;
        const cur = latest.current;
        base.current = cur.strokes;
        if (cur.select) {
          if (!(cur.canvasW > 0)) return;
          const fx = x / cur.canvasW;
          const fy = y / cur.canvasW;
          const unit = cur.strokeScale / cur.canvasW;
          const reach = SELECT_REACH_PX / cur.canvasW;
          const sel = selectedRef.current;
          const selBox = selectionBox(cur.strokes, sel);
          const handle = selBox ? handleAt(selBox, fx, fy, HANDLE_REACH_PX / cur.canvasW) : null;
          if (selBox && handle) {
            editRef.current = { kind: 'resize', handle, box: selBox, at: sel, strokes: sel.map(i => cur.strokes[i]!) };
            return;
          }
          // A touch on any picked stroke grabs the whole pick; otherwise the topmost stroke under it becomes the pick.
          let at = sel;
          if (!sel.some(i => cur.strokes[i] && strokeHit(cur.strokes[i]!, fx, fy, reach, unit))) {
            const hit = hitStrokeIndex(cur.strokes, fx, fy, reach, unit);
            if (hit < 0) {
              // Empty page: a rubber band starts here.
              editRef.current = { kind: 'band', from: { x: fx, y: fy } };
              return;
            }
            at = [hit];
            pick(at);
          }
          const box = selectionBox(cur.strokes, at);
          if (box) editRef.current = { kind: 'move', box, from: { x: fx, y: fy }, at, strokes: at.map(i => cur.strokes[i]!) };
        } else if (cur.erase) {
          // Strokes are stored as fractions of the canvas width, so the touch
          // and the eraser's reach are converted to the same units. `unit` is
          // one WIDTH unit in those units (a stroke's `width` times
          // `strokeScale` pixels), which is what turns a stroke's width into
          // the right reach. The eraser's own reach is a fixed number of
          // screen pixels, whatever the scale.
          if (!(cur.canvasW > 0)) return; // not laid out yet — nothing to erase against
          const px = 1 / cur.canvasW;                  // one pixel, in stored units
          const unit = cur.strokeScale / cur.canvasW;  // one WIDTH unit, in stored units
          const fx = x * px;
          const fy = y * px;
          const next = eraseAt(cur.strokes, fx, fy, ERASER_RADIUS * px, unit);
          lastErase.current = { x: fx, y: fy };
          erasedRef.current = next;
          setErased(next);
        } else if (cur.shape) {
          if (!(cur.canvasW > 0)) return;
          const at = { x: x / cur.canvasW, y: y / cur.canvasW };
          shapeDrag.current = { kind: cur.shape, from: at, to: at };
          const s: Stroke = { color: cur.color, width: cur.width, points: shapePoints(cur.shape, at, at) };
          draftRef.current = s;
          setDraft(s);
        } else {
          // A single point would draw nothing; start with a zero-length
          // segment so a tap leaves a dot.
          const first = appendInkPoint('', x, y, cur.canvasW);
          if (!first) return; // not laid out yet — nothing to anchor the stroke to
          const s: Stroke = { color: cur.color, width: cur.width, points: `${first} ${first}` };
          draftRef.current = s;
          setDraft(s);
        }
      },
      onPanResponderMove: ev => {
        const { locationX: x, locationY: y } = ev.nativeEvent;
        const cw = latest.current.canvasW;
        const edit = editRef.current;
        if (edit) {
          if (!(cw > 0)) return;
          const fx = x / cw;
          const fy = y / cw;
          if (edit.kind === 'band') {
            const next = boxFromPoints(edit.from.x, edit.from.y, fx, fy);
            bandRef.current = next;
            setBand(next);
            return;
          }
          let next: Stroke[];
          if (edit.kind === 'move') {
            const d = clampMove(edit.box, fx - edit.from.x, fy - edit.from.y);
            next = edit.strokes.map(st => moveStroke(st, d.dx, d.dy));
          } else {
            const to = resizeBox(edit.box, edit.handle, fx, fy);
            next = edit.strokes.map(st => scaleStroke(st, edit.box, to));
          }
          const shown = { at: edit.at, strokes: next };
          previewRef.current = shown;
          setPreview(shown);
        } else if (erasedRef.current) {
          if (!(cw > 0)) return;
          const px = 1 / cw;
          const unit = latest.current.strokeScale / cw;
          const fx = x * px;
          const fy = y * px;
          const from = lastErase.current ?? { x: fx, y: fy };
          const next = eraseAlong(erasedRef.current, from.x, from.y, fx, fy, ERASER_RADIUS * px, unit);
          lastErase.current = { x: fx, y: fy };
          if (next !== erasedRef.current) {
            erasedRef.current = next;
            setErased(next);
          }
        } else if (draftRef.current && shapeDrag.current) {
          if (!(cw > 0)) return;
          const drag = shapeDrag.current;
          drag.to = { x: x / cw, y: y / cw };
          const s: Stroke = { ...draftRef.current, points: shapePoints(drag.kind, drag.from, drag.to) };
          draftRef.current = s;
          setDraft(s);
        } else if (draftRef.current) {
          const s: Stroke = { ...draftRef.current, points: appendInkPoint(draftRef.current.points, x, y, cw) };
          draftRef.current = s;
          setDraft(s);
        }
      },
      onPanResponderRelease: finish,
      onPanResponderTerminate: finish,
    });
  }, []);

  const shown = useMemo(
    () =>
      preview
        ? strokes.map((s, i) => {
            const k = preview.at.indexOf(i);
            return k >= 0 ? preview.strokes[k]! : s;
          })
        : strokes,
    [strokes, preview],
  );
  const pickedBox = select ? selectionBox(shown, selected) : null;
  const pickedPad = select && pickedBox
    ? (Math.max(...selected.map(i => shown[i]?.width ?? DEFAULT_STROKE_WIDTH)) * strokeScale) / 2
    : 0;

  return (
    <View
      {...(active ? responder.panHandlers : {})}
      // box-only: the Svg children never become the event target, so
      // locationX/Y are always relative to this view (on web a child target
      // would make them relative to the polyline instead).
      pointerEvents={active ? 'box-only' : 'none'}
      onLayout={e => setCanvasW(e.nativeEvent.layout.width)}
      style={[StyleSheet.absoluteFill, active && Platform.OS === 'web' && ({ touchAction: 'none', cursor: select ? 'default' : 'crosshair' } as any)]}
    >
      <Svg width="100%" height="100%">
        <StrokeLines strokes={erased ?? shown} canvasW={canvasW} strokeScale={strokeScale} />
        {draft && <StrokeLines strokes={[draft]} canvasW={canvasW} strokeScale={strokeScale} />}
        {pickedBox ? <SelectionFrame box={pickedBox} canvasW={canvasW} pad={pickedPad} /> : null}
        {band ? (
          <Rect
            x={band.minX * canvasW}
            y={band.minY * canvasW}
            width={(band.maxX - band.minX) * canvasW}
            height={(band.maxY - band.minY) * canvasW}
            fill={DECK_ACCENT}
            fillOpacity={0.08}
            stroke={DECK_ACCENT}
            strokeWidth={1}
            strokeDasharray="4 3"
          />
        ) : null}
      </Svg>
    </View>
  );
});

/** The dashed frame and four corner handles around the selected stroke, or around the whole group when several are picked. */
function SelectionFrame({ box, canvasW, pad }: { box: Box; canvasW: number; pad: number }) {
  const x = box.minX * canvasW - pad;
  const y = box.minY * canvasW - pad;
  const w = (box.maxX - box.minX) * canvasW + pad * 2;
  const h = (box.maxY - box.minY) * canvasW + pad * 2;
  const corners: [number, number][] = [[x, y], [x + w, y], [x, y + h], [x + w, y + h]];
  return (
    <>
      <Rect x={x} y={y} width={w} height={h} fill="none" stroke={DECK_ACCENT} strokeWidth={1.5} strokeDasharray="6 4" />
      {corners.map(([cx, cy], i) => (
        <Rect key={i} x={cx - 5} y={cy - 5} width={10} height={10} rx={2} fill="#fff" stroke={DECK_ACCENT} strokeWidth={2} />
      ))}
    </>
  );
}

/** Colour swatches + undo + clear, floated over the stage while the pen is on. */
export function PenPalette({ color, onColor, onUndo, onClear, canUndo, labels }: {
  color: string;
  onColor: (c: string) => void;
  onUndo: () => void;
  onClear: () => void;
  canUndo: boolean;
  labels: { undo: string; clear: string; colors: string[] };
}) {
  return (
    <View style={styles.palette}>
      {PEN_COLORS.map((c, i) => (
        <Pressable
          key={c}
          onPress={() => onColor(c)}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={labels.colors[i]}
          aria-selected={c === color}
          style={[styles.swatch, { backgroundColor: c }, c === color && styles.swatchOn]}
        />
      ))}
      <View style={styles.divider} />
      <Pressable onPress={onUndo} disabled={!canUndo} hitSlop={6} accessibilityRole="button" accessibilityLabel={labels.undo} style={{ opacity: canUndo ? 1 : 0.35 }}>
        <Ionicons name="arrow-undo-outline" size={20} color={DECK_MUTED} />
      </Pressable>
      <Pressable onPress={onClear} disabled={!canUndo} hitSlop={6} accessibilityRole="button" accessibilityLabel={labels.clear} style={{ opacity: canUndo ? 1 : 0.35 }}>
        <Ionicons name="trash-outline" size={20} color={DECK_MUTED} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  palette: {
    position: 'absolute', bottom: 12, alignSelf: 'center',
    flexDirection: 'row', alignItems: 'center', gap: 14,
    paddingHorizontal: 16, paddingVertical: 10, borderRadius: 24,
    backgroundColor: DECK_CARD_BG, borderWidth: 1, borderColor: DECK_BORDER,
  },
  swatch: { width: 24, height: 24, borderRadius: 12 },
  swatchOn: { borderWidth: 3, borderColor: DECK_BORDER, transform: [{ scale: 1.2 }] },
  divider: { width: 1, height: 20, backgroundColor: DECK_BORDER },
});
