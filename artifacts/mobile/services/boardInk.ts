/**
 * Picking, moving, copying, recolouring and deleting strokes AND typed texts together on the whiteboard.
 *
 * Strokes are polylines in fractions of the canvas width; a `TextItem` is in canvas units (1280x720)
 * and has no measured size, so its box here is the estimate `textExtent` gives. Everything below works
 * in the strokes' unit (fractions of the width, the page 1 wide and `PAGE_H` tall) and converts a text
 * at its edge. `boardTransform.ts` holds the single-stroke maths this builds on.
 *
 * Free of react-native so `node --test` can load it.
 */
import {
  DUPLICATE_OFFSET,
  clampMove,
  hitStrokeIndex,
  moveStroke,
  scaleStroke,
  strokeBox,
  strokesInBox,
  unionBox,
  boxesIntersect,
  type Box,
} from './boardTransform.ts';
import {
  CANVAS_W,
  MAX_TEXTS_PER_PAGE,
  MAX_TEXT_SIZE,
  MIN_TEXT_SIZE,
  textExtent,
  type Stroke,
  type TextItem,
} from './whiteboardModel.ts';

/** What is on a page: the two lists a pick indexes into. */
export type Ink = { strokes: readonly Stroke[]; texts: readonly TextItem[] };
/** Indices into `Ink.strokes` and `Ink.texts`, ascending. */
export type Pick = { strokes: number[]; texts: number[] };

export const NO_PICK: Pick = { strokes: [], texts: [] };
export const pickSize = (p: Pick): number => p.strokes.length + p.texts.length;

const round = (n: number) => Number(n.toFixed(5));
const round1 = (n: number) => Math.round(n * 10) / 10;

/** A text's estimated box in the strokes' unit. */
export function textBox(t: TextItem): Box {
  const e = textExtent(t);
  return { minX: round(e.minX / CANVAS_W), minY: round(e.minY / CANVAS_W), maxX: round(e.maxX / CANVAS_W), maxY: round(e.maxY / CANVAS_W) };
}

/** The text shifted by (dx, dy), which are in the strokes' unit. */
export function moveTextBy(t: TextItem, dx: number, dy: number): TextItem {
  return { ...t, x: round1(t.x + dx * CANVAS_W), y: round1(t.y + dy * CANVAS_W) };
}

/**
 * The text with `from` stretched onto `to`: its near corner follows the mapped corner and its size
 * follows the smaller of the two scale factors, so it never spills out of the box it was dragged to.
 */
export function scaleTextBox(t: TextItem, from: Box, to: Box): TextItem {
  const fw = from.maxX - from.minX;
  const fh = from.maxY - from.minY;
  const sx = fw > 0 ? (to.maxX - to.minX) / fw : 1;
  const sy = fh > 0 ? (to.maxY - to.minY) / fh : 1;
  const k = Math.min(sx, sy);
  const b = textBox(t);
  const nearX = t.rtl ? b.maxX : b.minX;
  const mx = fw > 0 ? to.minX + ((nearX - from.minX) / fw) * (to.maxX - to.minX) : to.minX;
  const my = fh > 0 ? to.minY + ((b.minY - from.minY) / fh) * (to.maxY - to.minY) : to.minY;
  const size = Math.min(MAX_TEXT_SIZE, Math.max(MIN_TEXT_SIZE, round1(t.size * k)));
  return { ...t, x: round1(mx * CANVAS_W), y: round1(my * CANVAS_W), size };
}

const ascending = (n: number, picked: readonly number[]): number[] =>
  [...new Set(picked)].filter(i => Number.isInteger(i) && i >= 0 && i < n).sort((a, b) => a - b);

/** The pick with indices that no longer exist dropped (a pick can outlive a page change by one render). */
export function validPick(ink: Ink, pick: Pick): Pick {
  return { strokes: ascending(ink.strokes.length, pick.strokes), texts: ascending(ink.texts.length, pick.texts) };
}

/** The box around everything picked, or null when nothing valid is. */
export function pickBox(ink: Ink, pick: Pick): Box | null {
  const boxes: Box[] = [];
  for (const i of pick.strokes) {
    const b = ink.strokes[i] ? strokeBox(ink.strokes[i]!) : null;
    if (b) boxes.push(b);
  }
  for (const i of pick.texts) if (ink.texts[i]) boxes.push(textBox(ink.texts[i]!));
  return unionBox(boxes);
}

/** Everything a rubber band touches: strokes by their box, texts by their estimated box. */
export function inkInBox(ink: Ink, band: Box): Pick {
  return {
    strokes: strokesInBox(ink.strokes, band),
    texts: ink.texts.flatMap((t, i) => (boxesIntersect(textBox(t), band) ? [i] : [])),
  };
}

/** Is (x, y) on the text, within `reach` of its estimated box? */
export function textHit(t: TextItem, x: number, y: number, reach: number): boolean {
  const b = textBox(t);
  return x >= b.minX - reach && x <= b.maxX + reach && y >= b.minY - reach && y <= b.maxY + reach;
}

/** The topmost thing under (x, y): a text (drawn over the ink) before a stroke, the latest first. Null for empty page. */
export function hitInk(ink: Ink, x: number, y: number, reach: number, unit = 1): Pick | null {
  for (let i = ink.texts.length - 1; i >= 0; i--) {
    if (textHit(ink.texts[i]!, x, y, reach)) return { strokes: [], texts: [i] };
  }
  const s = hitStrokeIndex(ink.strokes, x, y, reach, unit);
  return s >= 0 ? { strokes: [s], texts: [] } : null;
}

/** Does a touch at (x, y) land on something already picked? */
export function pickedHit(ink: Ink, pick: Pick, x: number, y: number, reach: number, unit = 1): boolean {
  const hit = hitInk(
    { strokes: ink.strokes.map((s, i) => (pick.strokes.includes(i) ? s : { ...s, points: '' })), texts: ink.texts },
    x,
    y,
    reach,
    unit,
  );
  return !!hit && (hit.strokes.some(i => pick.strokes.includes(i)) || hit.texts.some(i => pick.texts.includes(i)));
}

/** The page without what is picked. Nothing valid picked gives the same ink back. */
export function removeInk(ink: Ink, pick: Pick): Ink {
  const p = validPick(ink, pick);
  if (pickSize(p) === 0) return ink;
  const s = new Set(p.strokes);
  const t = new Set(p.texts);
  return { strokes: ink.strokes.filter((_, i) => !s.has(i)), texts: ink.texts.filter((_, i) => !t.has(i)) };
}

/** What is picked, in `color`. Everything already that colour (or nothing picked) gives the same ink back. */
export function recolorInk(ink: Ink, pick: Pick, color: string): Ink {
  const p = validPick(ink, pick);
  const s = new Set(p.strokes);
  const t = new Set(p.texts);
  const differs = p.strokes.some(i => ink.strokes[i]!.color !== color) || p.texts.some(i => ink.texts[i]!.color !== color);
  if (!differs) return ink;
  return {
    strokes: ink.strokes.map((x, i) => (s.has(i) ? { ...x, color } : x)),
    texts: ink.texts.map((x, i) => (t.has(i) ? { ...x, color } : x)),
  };
}

/**
 * Copies of what is picked, appended on top in their own order and nudged aside together (kept on the
 * page). `pick` is where the copies now sit. A page already holding `MAX_TEXTS_PER_PAGE` texts gets
 * the stroke copies and as many text copies as fit. Nothing valid picked gives the same ink back.
 */
export function duplicateInk(ink: Ink, pick: Pick): { ink: Ink; pick: Pick } {
  const p = validPick(ink, pick);
  const box = pickBox(ink, p);
  if (pickSize(p) === 0 || !box) return { ink, pick };
  const { dx, dy } = clampMove(box, DUPLICATE_OFFSET, DUPLICATE_OFFSET);
  const room = Math.max(0, MAX_TEXTS_PER_PAGE - ink.texts.length);
  const textCopies = p.texts.slice(0, room).map(i => moveTextBy(ink.texts[i]!, dx, dy));
  const strokeCopies = p.strokes.map(i => moveStroke(ink.strokes[i]!, dx, dy));
  return {
    ink: { strokes: [...ink.strokes, ...strokeCopies], texts: [...ink.texts, ...textCopies] },
    pick: {
      strokes: strokeCopies.map((_, k) => ink.strokes.length + k),
      texts: textCopies.map((_, k) => ink.texts.length + k),
    },
  };
}

/** The picked things moved by (dx, dy), as lists in the same order (only the picked entries differ). */
export function moveInk(ink: Ink, pick: Pick, dx: number, dy: number): Ink {
  return {
    strokes: ink.strokes.map((s, i) => (pick.strokes.includes(i) ? moveStroke(s, dx, dy) : s)),
    texts: ink.texts.map((t, i) => (pick.texts.includes(i) ? moveTextBy(t, dx, dy) : t)),
  };
}

/** The picked things stretched from box `from` onto `to`. */
export function scaleInk(ink: Ink, pick: Pick, from: Box, to: Box): Ink {
  return {
    strokes: ink.strokes.map((s, i) => (pick.strokes.includes(i) ? scaleStroke(s, from, to) : s)),
    texts: ink.texts.map((t, i) => (pick.texts.includes(i) ? scaleTextBox(t, from, to) : t)),
  };
}

/** Where picked things line up: to the left/right edge or the middle of the group's box, or to its top/bottom edge or middle. */
export type AlignMode = 'left' | 'centerX' | 'right' | 'top' | 'middle' | 'bottom';
export const ALIGN_MODES: readonly AlignMode[] = ['left', 'centerX', 'right', 'top', 'middle', 'bottom'];
/** Spread along the page's width (`h`) or height (`v`). */
export type DistributeAxis = 'h' | 'v';

/** A move smaller than this (a tenth of a pixel on a 1280 page) is no move, so aligning twice changes nothing the second time. */
const ARRANGE_EPS = 0.0001;

type Item = { kind: 'stroke' | 'text'; i: number; box: Box };

/** Each picked stroke or text with its box, in pick order (strokes first). Things with no box (a stroke without points) are left out. */
function pickedItems(ink: Ink, pick: Pick): Item[] {
  const p = validPick(ink, pick);
  const items: Item[] = [];
  for (const i of p.strokes) {
    const box = strokeBox(ink.strokes[i]!);
    if (box) items.push({ kind: 'stroke', i, box });
  }
  for (const i of p.texts) items.push({ kind: 'text', i, box: textBox(ink.texts[i]!) });
  return items;
}

/** The ink with each item shifted by its own (dx, dy). Nothing moving gives the same ink back. */
function shiftItems(ink: Ink, moves: { item: Item; dx: number; dy: number }[]): Ink {
  const real = moves.filter(m => Math.abs(m.dx) > ARRANGE_EPS || Math.abs(m.dy) > ARRANGE_EPS);
  if (real.length === 0) return ink;
  const strokes = ink.strokes.slice();
  const texts = ink.texts.slice();
  for (const { item, dx, dy } of real) {
    if (item.kind === 'stroke') strokes[item.i] = moveStroke(ink.strokes[item.i]!, dx, dy);
    else texts[item.i] = moveTextBy(ink.texts[item.i]!, dx, dy);
  }
  return { strokes, texts };
}

/**
 * Lines the picked things up against their shared box: every one's left edge (or middle, or right edge,
 * top, centre line, bottom) lands on the group's. Needs two or more things; fewer, or things already
 * lined up, give the same ink back. The group's own box does not change, so nothing leaves the page.
 */
export function alignInk(ink: Ink, pick: Pick, mode: AlignMode): Ink {
  const items = pickedItems(ink, pick);
  const group = unionBox(items.map(it => it.box));
  if (items.length < 2 || !group) return ink;
  return shiftItems(
    ink,
    items.map(item => {
      const b = item.box;
      switch (mode) {
        case 'left': return { item, dx: group.minX - b.minX, dy: 0 };
        case 'right': return { item, dx: group.maxX - b.maxX, dy: 0 };
        case 'centerX': return { item, dx: (group.minX + group.maxX) / 2 - (b.minX + b.maxX) / 2, dy: 0 };
        case 'top': return { item, dx: 0, dy: group.minY - b.minY };
        case 'bottom': return { item, dx: 0, dy: group.maxY - b.maxY };
        case 'middle': return { item, dx: 0, dy: (group.minY + group.maxY) / 2 - (b.minY + b.maxY) / 2 };
      }
    }),
  );
}

/**
 * Spaces the picked things evenly along an axis: the same gap between each neighbour, in the order they
 * already sit (by centre). The group's outer edges stay where they are, so only the middle ones move.
 * Needs three or more things; fewer, or things already evenly spaced, give the same ink back.
 */
export function distributeInk(ink: Ink, pick: Pick, axis: DistributeAxis): Ink {
  const items = pickedItems(ink, pick);
  const group = unionBox(items.map(it => it.box));
  if (items.length < 3 || !group) return ink;
  const lo = (b: Box) => (axis === 'h' ? b.minX : b.minY);
  const hi = (b: Box) => (axis === 'h' ? b.maxX : b.maxY);
  const sorted = items.slice().sort((a, b) => lo(a.box) + hi(a.box) - (lo(b.box) + hi(b.box)));
  const span = hi(group) - lo(group);
  const sizes = sorted.reduce((sum, it) => sum + (hi(it.box) - lo(it.box)), 0);
  const gap = (span - sizes) / (sorted.length - 1);
  let at = lo(group);
  const moves = sorted.map(item => {
    const shift = at - lo(item.box);
    at += hi(item.box) - lo(item.box) + gap;
    return axis === 'h' ? { item, dx: shift, dy: 0 } : { item, dx: 0, dy: shift };
  });
  return shiftItems(ink, moves);
}
