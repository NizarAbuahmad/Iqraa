/**
 * The `fact-triangle` figure: its gate and its answer-key check. A fact triangle holds three numbers in its corners,
 * `top` and the two bottom ones, related by one operation (`top = left + right` or `top = left × right`). A question
 * hides exactly ONE corner, and that corner's number is the answer, so it is printed nowhere (`layoutFactTriangle` draws
 * no text in the hidden corner, `figureAltText` names none). Never repairs: a triangle whose numbers do not obey its
 * operation, with no hidden corner, or with an unknown key is refused whole and the question shows its words.
 *
 * Callers must plan for: `hidden` is required (a triangle that hides nothing asks nothing), `op` is required (a
 * missing sign is two different questions), and a multiplication triangle needs both bottom corners at least 1
 * (a zero corner has no division fact).
 */
import { FIGURE_LIMITS as L } from './limits.ts';
import { isNum, type Rec } from './labels.ts';
import { numberIn } from './numberIn.ts';
import type { FactTriangleFigure } from './types.ts';

const KEYS = new Set(['kind', 'top', 'left', 'right', 'op', 'hidden']);
const isInt = (v: unknown): v is number => isNum(v) && Number.isInteger(v) && !Object.is(v, -0);

export function resolveFactTriangle(raw: Rec): FactTriangleFigure | null {
  if (!Object.keys(raw).every(k => KEYS.has(k))) return null;
  const { top, left, right, op, hidden } = raw;
  if (!isInt(top) || !isInt(left) || !isInt(right)) return null;
  if ([top, left, right].some(v => v < 0 || v > L.triangleMax)) return null;
  if (op !== 'add' && op !== 'mul') return null;
  if (hidden !== 'top' && hidden !== 'left' && hidden !== 'right') return null;
  if (op === 'add' ? top !== left + right : left < 1 || right < 1 || top !== left * right) return null;
  return { kind: 'fact-triangle', top, left, right, op, hidden };
}

/** The number the hidden corner holds: the one number this drawing's question can have as its key. */
export function hiddenCorner(f: FactTriangleFigure): number {
  return f[f.hidden];
}

/**
 * Does a bare-number answer key fit the drawing? Exactly the hidden corner's number. An answer in words cannot be
 * judged and passes. (Not `figureLeaksAnswer`: the hidden number is printed nowhere, and a double such as 3 + 3 prints the
 * same number in another corner without giving anything away.)
 */
export function factTriangleAnswerAgrees(f: FactTriangleFigure, answer: string): boolean {
  const n = numberIn(answer);
  if (n === null) return true;
  return n === hiddenCorner(f);
}
