/**
 * The `hundred-chart` figure: its gate and its answer-key checks. Never repairs; every rule that fails returns null and
 * the caller shows words. The chart prints every number of its window except the blank cells, so the blank cells ARE the
 * question and their numbers are printed nowhere (`layoutHundredChart` draws no text in a blank cell, `figureAltText`
 * states no blank number). Every key is allow-listed, so a misspelt key refuses the figure instead of dropping a field.
 *
 * Callers must plan for: the lists are written in ascending order whatever order they came in, a chart with nothing
 * blank and nothing shaded is refused (it asks nothing), and a cell is a whole number, `-0` refused (it would not
 * survive a JSON round trip unchanged).
 */
import { FIGURE_LIMITS as L } from './limits.ts';
import { isNum, type Rec } from './labels.ts';
import { numberIn } from './numberIn.ts';
import type { HundredChartFigure } from './types.ts';

const KEYS = new Set(['kind', 'startRow', 'rows', 'hidden', 'shaded']);
const isInt = (v: unknown): v is number => isNum(v) && Number.isInteger(v) && !Object.is(v, -0);

/** A list of distinct whole numbers inside the window, at most `max` of them, ascending; null when any rule fails. */
function cells(v: unknown, max: number, lo: number, hi: number): number[] | null {
  if (!Array.isArray(v) || v.length > max) return null;
  const out: number[] = [];
  for (const c of v) {
    if (!isInt(c) || c < lo || c > hi) return null;
    out.push(c);
  }
  if (new Set(out).size !== out.length) return null;
  return out.sort((a, b) => a - b);
}

export function resolveHundredChart(raw: Rec): HundredChartFigure | null {
  if (!Object.keys(raw).every(k => KEYS.has(k))) return null;
  const { startRow, rows } = raw;
  if (!isInt(startRow) || !isInt(rows) || startRow < 0 || rows < 1 || startRow + rows > L.hundredRows) return null;
  const lo = startRow * 10 + 1;
  const hi = (startRow + rows) * 10;
  const hidden = cells(raw['hidden'], L.hundredMaxHidden, lo, hi);
  const shaded = cells(raw['shaded'], L.hundredMaxShaded, lo, hi);
  if (!hidden || !shaded) return null;
  if (hidden.length + shaded.length === 0) return null;
  if (hidden.some(h => shaded.includes(h))) return null;
  return { kind: 'hundred-chart', startRow, rows, hidden, shaded };
}

/** The numbers the chart's own cells determine: a blank, a shaded cell, a neighbour of either (one or ten away), and each count. */
function determined(f: HundredChartFigure): Set<number> {
  const ok = new Set<number>([f.hidden.length, f.shaded.length]);
  for (const c of [...f.hidden, ...f.shaded]) {
    ok.add(c);
    for (const d of [1, -1, 10, -10]) {
      const n = c + d;
      if (n >= 1 && n <= 100) ok.add(n);
    }
  }
  return ok;
}

/**
 * Does a bare-number answer key fit the drawing? Narrow on purpose: an answer in words cannot be judged and passes. A number
 * must be one the cells determine: a blank, a shaded cell, a cell one or ten away from either, or how many cells are blank
 * or shaded.
 */
export function hundredChartAnswerAgrees(f: HundredChartFigure, answer: string): boolean {
  const n = numberIn(answer);
  if (n === null) return true;
  return determined(f).has(n);
}

/**
 * A bare-number key that is a number the chart PRINTS is the answer on the page, when something is blank: the question is
 * about the blanks, so a key found elsewhere on the board is wrong or read off. A count of the blank or shaded cells is not
 * a leak, and a chart with nothing blank asks about what is printed, so it flags nothing.
 */
export function hundredChartLeaksAnswer(f: HundredChartFigure, answer: string): boolean {
  if (f.hidden.length === 0) return false;
  const n = numberIn(answer);
  if (n === null) return false;
  const lo = f.startRow * 10 + 1;
  const hi = (f.startRow + f.rows) * 10;
  if (n < lo || n > hi || f.hidden.includes(n)) return false;
  return n !== f.hidden.length && n !== f.shaded.length;
}
