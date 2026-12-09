import React, { forwardRef, memo, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { PanResponder, Platform, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Polyline, Rect } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { appendInkPoint, scaleInkPoints } from '@/services/penInk';
import { isShapeBigEnough, shapePoints, type InkPoint, type ShapeKind } from '@/services/boardShapes';
import { dragGrip, gripAt, nearEdge, projectOnEdge, type Grip, type Instruments } from '@/services/boardInstruments';
import { InstrumentArt } from './InstrumentArt';
import { recognizeShape } from '@/services/boardSnap';
import { boxFromPoints, clampMove, handleAt, resizeBox, type Box, type Handle } from '@/services/boardTransform';
import {
  NO_PICK,
  duplicateInk,
  alignInk,
  distributeInk,
  type AlignMode,
  type DistributeAxis,
  hitInk,
  inkInBox,
  moveInk,
  pickBox,
  pickedHit,
  recolorInk,
  removeInk,
  scaleInk,
  validPick,
  type Ink,
  type Pick,
} from '@/services/boardInk';
import { DECK_ACCENT, DECK_BORDER, DECK_CARD_BG, DECK_MUTED } from '@/services/deckTheme';
import { PEN_COLORS } from '@/services/penColors';
import { DEFAULT_STROKE_WIDTH, ERASER_RADIUS, eraseAlong, eraseAt, type Stroke, type TextItem } from '@/services/whiteboardModel';

/** How far from a stroke a touch still selects it, and from a corner still grabs its handle (screen pixels). */
const SELECT_REACH_PX = 12;
const HANDLE_REACH_PX = 22;
/** A move or resize smaller than this (stored units, about 1.5 px on a 1280 page) is a tap, not an edit. */
const EDIT_SLOP = 0.0012;
/** A rubber band smaller than this on both sides (stored units, about 5 px on a 1280 page) was a tap on empty page: it picks nothing. */
const BAND_MIN = 0.004;
/** Pen held this long (ms) within `HOLD_SLOP_PX` of where it stopped turns a rough line, box or circle into a clean one. */
const SNAP_HOLD_MS = 600;
const HOLD_SLOP_PX = 6;
/** How near (pixels) a touch must be to an instrument's grip to take it, and to the ruler's edge to be held to it. */
const GRIP_REACH_PX = 22;
const RULER_REACH_PX = 18;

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

const NO_TEXTS: readonly TextItem[] = [];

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
/** What the board's selection bar can do to what is picked (strokes and texts). Each is one history step, like any edit. */
export type PenCanvasHandle = {
  /** Recolour the picked strokes; they stay picked. */
  recolor: (color: string) => void;
  /** Add copies on top, nudged aside together, and pick the copies. */
  duplicate: () => void;
  /** Remove the picked strokes. */
  remove: () => void;
  /** Line the picked things up against their shared box (two or more picked); they stay picked. */
  align: (mode: AlignMode) => void;
  /** Space the picked things evenly along an axis (three or more picked); they stay picked. */
  distribute: (axis: DistributeAxis) => void;
};

export const PenCanvas = forwardRef<PenCanvasHandle, {
  strokes: Stroke[];
  /** The page's typed texts. Only the select tool uses them (to pick, move, copy, recolour and delete them with the ink). */
  texts?: readonly TextItem[];
  color: string;
  active: boolean;
  onChange: (next: Stroke[]) => void;
  /** A select edit changes strokes and texts together, so it is one history step: both lists at once. */
  onChangeInk?: (strokes: Stroke[], texts: TextItem[]) => void;
  /** While a picked text is being moved or resized, the texts as they would be (null when not). The text layer draws these. */
  onTextPreview?: (texts: readonly TextItem[] | null) => void;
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
  /** Told what is picked (indices into the strokes and the texts, ascending), empty when nothing. Lets the screen show actions for it. */
  onSelect?: (pick: Pick) => void;
  /** The ruler and protractor laid on the page (never ink). A pen or line stroke that starts at the ruler's edge runs along it; their grips move and turn them. */
  instruments?: Instruments;
  onInstruments?: (next: Instruments) => void;
  /** Writes a protractor number in the language's digits. */
  digits?: (n: number) => string;
}>(function PenCanvas({ strokes, texts = NO_TEXTS, color, active, onChange, onChangeInk, onTextPreview, width = DEFAULT_STROKE_WIDTH, erase = false, shape = null, select = false, strokeScale = 1, onSelect, instruments, onInstruments, digits = String }, ref) {
  // The canvas follows the slide's content box, so its width changes with the
  // stage. Strokes are stored relative to it and drawn at whatever it is now.
  const [canvasW, setCanvasW] = useState(0);
  // PanResponder is built once; read the latest props through a ref.
  const latest = useRef({ strokes, texts, color, width, erase, shape, select, onChange, onChangeInk, onTextPreview, canvasW, strokeScale, instruments, onInstruments });
  latest.current = { strokes, texts, color, width, erase, shape, select, onChange, onChangeInk, onTextPreview, canvasW, strokeScale, instruments, onInstruments };

  const [draft, setDraft] = useState<Stroke | null>(null);
  const [erased, setErased] = useState<Stroke[] | null>(null);
  const draftRef = useRef<Stroke | null>(null);
  const erasedRef = useRef<Stroke[] | null>(null);
  /** The committed strokes at the moment the finger went down — the identity reference for "erased nothing". */
  const base = useRef<Stroke[]>([]);
  const baseTexts = useRef<readonly TextItem[]>(NO_TEXTS);
  /** Where the eraser was last applied (in stored units), so a fast drag is swept rather than sampled. */
  const lastErase = useRef<{ x: number; y: number } | null>(null);
  /** While a shape is being dragged out: where it started and where the finger is now (stored units). */
  const shapeDrag = useRef<{ kind: ShapeKind; from: InkPoint; to: InkPoint } | null>(null);
  /** While a stroke is held to the ruler: where it follows (the ruler as it was when the pen went down). */
  const rulerLock = useRef<Instruments['ruler']>(null);
  /** While an instrument's grip is held: which one, where it was taken, and the instruments as they were then. */
  const gripDrag = useRef<{ grip: Grip; from: InkPoint; start: Instruments } | null>(null);
  /** Hold-to-snap: the timer, where the pen last moved (pixels), and whether this stroke has snapped to a rectangle or ellipse (then it stays put). */
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdAt = useRef<{ x: number; y: number } | null>(null);
  const snappedFixed = useRef(false);
  const clearHold = () => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = null;
    holdAt.current = null;
  };
  useEffect(() => clearHold, []);

  // The select tool: what is picked (strokes and texts), and the edit in progress (a move, a corner dragged, or a band).
  type Edit = { kind: 'move'; box: Box; from: InkPoint; pick: Pick; ink: Ink } | { kind: 'resize'; handle: Handle; box: Box; pick: Pick; ink: Ink } | { kind: 'band'; from: InkPoint };
  const [picked, setPicked] = useState<Pick>(NO_PICK);
  const [preview, setPreview] = useState<Ink | null>(null);
  const [band, setBand] = useState<Box | null>(null);
  const pickedRef = useRef<Pick>(NO_PICK);
  const previewRef = useRef<Ink | null>(null);
  const bandRef = useRef<Box | null>(null);
  const editRef = useRef<Edit | null>(null);
  const pick = (next: Pick) => {
    pickedRef.current = next;
    setPicked(next);
  };
  /** The lists this canvas last committed itself: a selection survives its own edit, but not an undo, a clear or another page. */
  const ownCommit = useRef<Ink | null>(null);
  useEffect(() => {
    const own = ownCommit.current;
    if (own && strokes === own.strokes && texts === own.texts) return;
    ownCommit.current = null;
    pick(NO_PICK);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [strokes, texts]);
  useEffect(() => {
    if (select) return;
    pick(NO_PICK);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [select]);
  useEffect(() => {
    onSelect?.(select ? picked : NO_PICK);
    // `onSelect` is read when the pick changes, not a reason to report again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picked, select]);

  /** Hand a select edit's result up, as one history step. */
  const commitInk = (next: Ink) => {
    const { onChange: set, onChangeInk: setBoth } = latest.current;
    if (setBoth) setBoth(next.strokes as Stroke[], next.texts as TextItem[]);
    else set(next.strokes as Stroke[]);
  };

  useImperativeHandle(ref, () => ({
    recolor: c => {
      const cur = { strokes: latest.current.strokes, texts: latest.current.texts };
      const next = recolorInk(cur, pickedRef.current, c);
      if (next === cur) return;
      ownCommit.current = next;
      commitInk(next);
    },
    duplicate: () => {
      const cur = { strokes: latest.current.strokes, texts: latest.current.texts };
      const r = duplicateInk(cur, pickedRef.current);
      if (r.ink === cur) return;
      ownCommit.current = r.ink;
      pick(r.pick);
      commitInk(r.ink);
    },
    remove: () => {
      const cur = { strokes: latest.current.strokes, texts: latest.current.texts };
      const next = removeInk(cur, pickedRef.current);
      if (next === cur) return;
      // Not an own commit: the pick goes with what it picked.
      pick(NO_PICK);
      commitInk(next);
    },
    align: mode => {
      const cur = { strokes: latest.current.strokes, texts: latest.current.texts };
      const next = alignInk(cur, pickedRef.current, mode);
      if (next === cur) return;
      ownCommit.current = next;
      commitInk(next);
    },
    distribute: axis => {
      const cur = { strokes: latest.current.strokes, texts: latest.current.texts };
      const next = distributeInk(cur, pickedRef.current, axis);
      if (next === cur) return;
      ownCommit.current = next;
      commitInk(next);
    },
  }), []);

  /** (Re)start the hold timer where the pen is now. When it runs out the freehand stroke is turned into the shape it was aiming for. */
  const armHold = (x: number, y: number) => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdAt.current = { x, y };
    holdTimer.current = setTimeout(() => {
      holdTimer.current = null;
      const d = draftRef.current;
      if (!d || shapeDrag.current || erasedRef.current || editRef.current) return;
      const snap = recognizeShape(d.points);
      if (!snap) return;
      // A line keeps following the pen (its end is where the pen is); a box or an oval holds still.
      shapeDrag.current = { kind: snap.kind, from: snap.a, to: snap.b };
      snappedFixed.current = snap.kind !== 'line';
      const next: Stroke = { ...d, points: shapePoints(snap.kind, snap.a, snap.b) };
      draftRef.current = next;
      setDraft(next);
    }, SNAP_HOLD_MS);
  };

  const responder = useMemo(() => {
    const finish = () => {
      clearHold();
      snappedFixed.current = false;
      rulerLock.current = null;
      if (gripDrag.current) {
        gripDrag.current = null;
        return;
      }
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
        const { strokes: curStrokes, texts: curTexts } = latest.current;
        const current: Ink = { strokes: curStrokes, texts: curTexts };
        if (edit.kind === 'band') {
          // A band picks what it touches; a tap on empty page (a band that never grew) picks nothing.
          const big = !!drawn && (drawn.maxX - drawn.minX > BAND_MIN || drawn.maxY - drawn.minY > BAND_MIN);
          pick(big ? inkInBox(current, drawn!) : NO_PICK);
          return;
        }
        latest.current.onTextPreview?.(null);
        const before = edit.box;
        const after = shown ? pickBox(shown, edit.pick) : null;
        const changed =
          !!after &&
          Math.max(
            Math.abs(after.minX - before.minX),
            Math.abs(after.minY - before.minY),
            Math.abs(after.maxX - before.maxX),
            Math.abs(after.maxY - before.maxY),
          ) > EDIT_SLOP;
        const unchanged =
          curStrokes === base.current &&
          curTexts === baseTexts.current &&
          edit.pick.strokes.every(i => curStrokes[i] === edit.ink.strokes[i]) &&
          edit.pick.texts.every(i => curTexts[i] === edit.ink.texts[i]);
        if (shown && changed && unchanged) {
          ownCommit.current = shown;
          commitInk(shown);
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
        baseTexts.current = cur.texts;
        // An instrument's grip comes first: a touch on it moves or turns the ruler / protractor instead of drawing.
        if (!cur.select && !cur.erase && cur.instruments && cur.canvasW > 0) {
          const at = { x: x / cur.canvasW, y: y / cur.canvasW };
          const grip = gripAt(cur.instruments, at, GRIP_REACH_PX / cur.canvasW);
          if (grip) {
            gripDrag.current = { grip, from: at, start: cur.instruments };
            return;
          }
        }
        if (cur.select) {
          if (!(cur.canvasW > 0)) return;
          const fx = x / cur.canvasW;
          const fy = y / cur.canvasW;
          const unit = cur.strokeScale / cur.canvasW;
          const reach = SELECT_REACH_PX / cur.canvasW;
          const ink: Ink = { strokes: cur.strokes, texts: cur.texts };
          const sel = validPick(ink, pickedRef.current);
          const selBox = pickBox(ink, sel);
          const handle = selBox ? handleAt(selBox, fx, fy, HANDLE_REACH_PX / cur.canvasW) : null;
          if (selBox && handle) {
            editRef.current = { kind: 'resize', handle, box: selBox, pick: sel, ink };
            return;
          }
          // A touch on anything picked grabs the whole pick; otherwise the topmost thing under it becomes the pick.
          let at = sel;
          if (!pickedHit(ink, sel, fx, fy, reach, unit)) {
            const hit = hitInk(ink, fx, fy, reach, unit);
            if (!hit) {
              // Empty page: a rubber band starts here.
              editRef.current = { kind: 'band', from: { x: fx, y: fy } };
              return;
            }
            at = hit;
            pick(at);
          }
          const box = pickBox(ink, at);
          if (box) editRef.current = { kind: 'move', box, from: { x: fx, y: fy }, pick: at, ink };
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
          let at = { x: x / cur.canvasW, y: y / cur.canvasW };
          // A line or arrow that starts on the ruler's edge runs along it.
          const ruler = cur.instruments?.ruler ?? null;
          if ((cur.shape === 'line' || cur.shape === 'arrow') && ruler && nearEdge(ruler, at, RULER_REACH_PX / cur.canvasW)) {
            rulerLock.current = ruler;
            at = projectOnEdge(ruler, at);
          }
          shapeDrag.current = { kind: cur.shape, from: at, to: at };
          const s: Stroke = { color: cur.color, width: cur.width, points: shapePoints(cur.shape, at, at) };
          draftRef.current = s;
          setDraft(s);
        } else {
          // A stroke that starts on the ruler's edge becomes a straight line along it.
          const ruler = cur.instruments?.ruler ?? null;
          if (ruler && cur.canvasW > 0) {
            const at = { x: x / cur.canvasW, y: y / cur.canvasW };
            if (nearEdge(ruler, at, RULER_REACH_PX / cur.canvasW)) {
              rulerLock.current = ruler;
              const p0 = projectOnEdge(ruler, at);
              shapeDrag.current = { kind: 'line', from: p0, to: p0 };
              const line: Stroke = { color: cur.color, width: cur.width, points: shapePoints('line', p0, p0) };
              draftRef.current = line;
              setDraft(line);
              return;
            }
          }
          // A single point would draw nothing; start with a zero-length
          // segment so a tap leaves a dot.
          const first = appendInkPoint('', x, y, cur.canvasW);
          if (!first) return; // not laid out yet — nothing to anchor the stroke to
          const s: Stroke = { color: cur.color, width: cur.width, points: `${first} ${first}` };
          draftRef.current = s;
          setDraft(s);
          armHold(x, y);
        }
      },
      onPanResponderMove: ev => {
        const { locationX: x, locationY: y } = ev.nativeEvent;
        const cw = latest.current.canvasW;
        const grabbed = gripDrag.current;
        if (grabbed) {
          if (cw > 0) latest.current.onInstruments?.(dragGrip(grabbed.start, grabbed.grip, grabbed.from, { x: x / cw, y: y / cw }));
          return;
        }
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
          let next: Ink;
          if (edit.kind === 'move') {
            const d = clampMove(edit.box, fx - edit.from.x, fy - edit.from.y);
            next = moveInk(edit.ink, edit.pick, d.dx, d.dy);
          } else {
            const to = resizeBox(edit.box, edit.handle, fx, fy);
            next = scaleInk(edit.ink, edit.pick, edit.box, to);
          }
          previewRef.current = next;
          setPreview(next);
          if (edit.pick.texts.length > 0) latest.current.onTextPreview?.(next.texts);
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
          if (!(cw > 0) || snappedFixed.current) return;
          const drag = shapeDrag.current;
          const to = { x: x / cw, y: y / cw };
          drag.to = rulerLock.current ? projectOnEdge(rulerLock.current, to) : to;
          const s: Stroke = { ...draftRef.current, points: shapePoints(drag.kind, drag.from, drag.to) };
          draftRef.current = s;
          setDraft(s);
        } else if (draftRef.current) {
          const s: Stroke = { ...draftRef.current, points: appendInkPoint(draftRef.current.points, x, y, cw) };
          draftRef.current = s;
          setDraft(s);
          const held = holdAt.current;
          if (!held || Math.hypot(x - held.x, y - held.y) > HOLD_SLOP_PX) armHold(x, y);
        }
      },
      onPanResponderRelease: finish,
      onPanResponderTerminate: finish,
    });
  }, []);

  const shown = preview ? preview.strokes : strokes;
  const shownInk: Ink = preview ?? { strokes, texts };
  const pickedBox = select ? pickBox(shownInk, picked) : null;
  const pickedPad = select && pickedBox && picked.strokes.length > 0
    ? (Math.max(...picked.strokes.map(i => shownInk.strokes[i]?.width ?? DEFAULT_STROKE_WIDTH)) * strokeScale) / 2
    : 0;

  return (
    <View
      {...(active ? responder.panHandlers : {})}
      // box-only: the Svg children never become the event target, so
      // locationX/Y are always relative to this view (on web a child target
      // would make them relative to the polyline instead).
      pointerEvents={active ? 'box-only' : 'none'}
      onLayout={e => setCanvasW(e.nativeEvent.layout.width)}
      style={[StyleSheet.absoluteFill, active && Platform.OS === 'web' && ({ touchAction: 'none', userSelect: 'none', cursor: select ? 'default' : 'crosshair' } as any)]}
    >
      <Svg width="100%" height="100%">
        {instruments && (instruments.ruler || instruments.protractor) ? (
          <InstrumentArt instruments={instruments} canvasW={canvasW} layer="bodies" digits={digits} />
        ) : null}
        <StrokeLines strokes={erased ?? (shown as Stroke[])} canvasW={canvasW} strokeScale={strokeScale} />
        {draft && <StrokeLines strokes={[draft]} canvasW={canvasW} strokeScale={strokeScale} />}
        {instruments && (instruments.ruler || instruments.protractor) && active && !select && !erase ? (
          <InstrumentArt instruments={instruments} canvasW={canvasW} layer="grips" digits={digits} />
        ) : null}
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
