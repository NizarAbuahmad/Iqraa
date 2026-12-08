/**
 * The drawing a worksheet or quiz question carries (`visual`). The server gates
 * it before it is stored; this gates again, because the teacher's screen and
 * the exports read the stored question directly.
 */
import { resolveFigure, type Figure, type FigureMode } from '@workspace/figure';

export function questionFigureOf(raw: unknown): Figure | null {
  return resolveFigure(raw, { early: 'question' });
}

/**
 * The view to draw: the student's paper shows the question view; the answer
 * key, and a slide once its answer is revealed, show the answer view.
 */
export function figureMode(opts: { isKey?: boolean; revealed?: boolean }): FigureMode {
  return opts.isKey || opts.revealed ? 'answer' : 'question';
}
