/**
 * The `column-mult` figure: a whole number times a one- or two-digit number, written stacked the way the NCCD Grade 5 book
 * teaches it (student book pp. 38-39, «ضَرْبُ الأَعْدادِ»). Unsolved it prints only the problem and its rule (the product is
 * the question); `solved` adds the carries, the partial products and the product. Never repairs: a rule that fails returns null.
 *
 * `a` has two to four digits and `b` is 2-9 or a two-digit number with no zero digit, so every row of the working is a real row
 * (a zero digit in `b` would make an empty partial product, which the book never draws).
 */
import { isNum, type Rec } from './labels.ts';
import { numberIn } from './numberIn.ts';
import type { ColumnMultFigure } from './types.ts';

const KEYS = new Set(['kind', 'a', 'b', 'solved']);
const isInt = (v: unknown): v is number => isNum(v) && Number.isInteger(v) && !Object.is(v, -0);

export function resolveColumnMult(raw: Rec): ColumnMultFigure | null {
  if (!Object.keys(raw).every(k => KEYS.has(k))) return null;
  const { a, b, solved } = raw;
  if (!isInt(a) || !isInt(b) || a < 10 || a > 9999 || b < 2 || b > 99) return null;
  if (b >= 10 && b % 10 === 0) return null;
  // Absent means unsolved: `solved: false` has two spellings of one figure, so only `true` is stored.
  if (solved !== undefined && solved !== true) return null;
  return { kind: 'column-mult', a, b, ...(solved === true ? { solved: true } : {}) };
}

/** The product, and for a two-digit multiplier the two partial products as the book writes them: a × ones, then a × tens with its zero. */
export const columnMultProduct = (f: ColumnMultFigure): number => f.a * f.b;
export function columnMultPartials(f: ColumnMultFigure): number[] {
  return f.b < 10 ? [] : [f.a * (f.b % 10), f.a * (f.b - (f.b % 10))];
}

/** Does a bare-number key fit? The product, or a partial product the working prints; words cannot be judged and pass. */
export function columnMultAnswerAgrees(f: ColumnMultFigure, answer: string): boolean {
  const n = numberIn(answer);
  if (n === null) return true;
  return n === columnMultProduct(f) || columnMultPartials(f).includes(n);
}

/** A solved drawing prints the product and the partial products, so a key equal to one is on the page; an unsolved one prints none. */
export function columnMultLeaksAnswer(f: ColumnMultFigure, answer: string): boolean {
  if (f.solved !== true) return false;
  const n = numberIn(answer);
  return n !== null && columnMultAnswerAgrees(f, answer);
}
