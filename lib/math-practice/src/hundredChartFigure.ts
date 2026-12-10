/**
 * Figure-bearing questions for the Grade 1 number-chart lesson «لوحة الأعداد»: the number that belongs in an empty cell,
 * the number that continues a coloured skip-counting pattern, and the number one or ten more or less than a coloured one.
 * Each draft is built from ONE parameter set: the figure draws it and the answer is the number the empty cell holds.
 *
 * The chart prints every number of its window except the empty cell, so the answer is printed nowhere. A window stops at
 * 90 (the Grade 1 bank never offers a number past 99, and a figure that reaches 100 would print it). The stems state no
 * digit: the relation is in words («بواحد», «بعشرة»), and the numbers are in the picture.
 *
 * The distractors are the lesson's own slips (one off, a row off, the last coloured number repeated). The answer is never
 * `verified` and carries no `check` (CLAUDE.md, *Things that have bitten before*).
 *
 * Imports are leaves only (`topicKit`, `@workspace/figure` types): `early.ts` imports this file.
 */
import type { HundredChartFigure } from '@workspace/figure';
import { int, numWrongs, pick, type Draft, type Rng } from './topicKit.ts';

type D = 'easy' | 'medium' | 'hard';

export const HUNDRED_FAMILIES = ['blank_one', 'blank_pattern', 'blank_step'] as const;
export type HundredFamily = (typeof HUNDRED_FAMILIES)[number];

/** The share of draws a hooked template turns into a figure question when the caller can show one (as the shapes: 0.4). */
export const HUNDRED_FIGURE_P = 0.4;

/** A window never reaches row 10, so no number past 90 is printed in a Grade 1 bank. */
const LAST_ROW = 8;
const rowOf = (n: number) => Math.floor((n - 1) / 10);
/** A wrong option a Grade 1 child could meet: 1 to 99. */
const g1 = (ans: number, cands: number[]) => numWrongs(ans, cands.filter(v => Number.isInteger(v) && v >= 1 && v <= 99));

/** The rows that hold `lo`..`hi`, widened to two rows so a window is never a single strip (deterministic in its inputs). */
function window(lo: number, hi: number): { startRow: number; rows: number } {
  let startRow = rowOf(lo);
  let rows = rowOf(hi) - startRow + 1;
  if (rows < 2) {
    if (startRow + 1 <= LAST_ROW) rows = 2;
    else { startRow -= 1; rows = 2; }
  }
  return { startRow, rows };
}

const chart = (startRow: number, rows: number, hidden: number[], shaded: number[]): HundredChartFigure =>
  ({ kind: 'hundred-chart', startRow, rows, hidden, shaded });

const STEP_WORDS = {
  1: { ar: 'يزيد بواحد على', en: 'one more than' },
  [-1]: { ar: 'يقل بواحد عن', en: 'one less than' },
  10: { ar: 'يزيد بعشرة على', en: 'ten more than' },
  [-10]: { ar: 'يقل بعشرة عن', en: 'ten less than' },
} as const;

export function hundredChartDraft(rng: Rng, diff: D, family: HundredFamily): Draft {
  switch (family) {
    case 'blank_one': {
      // three rows around the number, so the neighbours that make it findable are on the page
      const n = int(rng, 1, 90);
      const startRow = Math.min(Math.max(rowOf(n) - 1, 0), LAST_ROW - 2);
      return {
        eq: `hundred blank_one ${n}`,
        answer: String(n),
        // slips: the next and the previous number, and the number in the row above or below
        wrongs: g1(n, [n + 1, n - 1, n + 10, n - 10, n + 2]),
        ar: 'في لوحة الأعداد المرسومة، ما العدد الذي يجب أن يُكتب في الخانة الفارغة؟',
        en: 'On the number chart shown, which number belongs in the empty cell?',
        visual: chart(startRow, 3, [n], []),
      };
    }
    case 'blank_pattern': {
      // 3 or 4 coloured numbers counted on by s, then the empty cell holds the next one
      const s = pick(rng, diff === 'easy' ? [10, 5] : [2, 5, 10]);
      const k = int(rng, 3, 4);
      const a = int(rng, 1, 90 - s * k);
      const shaded = Array.from({ length: k }, (_, i) => a + s * i);
      const next = a + s * k;
      const w = window(a, next);
      return {
        eq: `hundred pattern ${a}, ${s}, ${k}`,
        answer: String(next),
        // slips: one step too many or too few, the number after the last coloured one, and a row down
        wrongs: g1(next, [next + 1, next - 1, shaded[k - 1]! + 1, next + 10, next + s]),
        ar: 'الأعداد الملوّنة في لوحة الأعداد تكوّن نمطًا. ما العدد الذي يكمل النمط في الخانة الفارغة؟',
        en: 'The coloured numbers on the number chart make a pattern. Which number completes the pattern in the empty cell?',
        visual: chart(w.startRow, w.rows, [next], shaded),
      };
    }
    case 'blank_step': {
      // one coloured number and an empty cell one or ten away, in the same row for one, in the same column for ten
      const d = pick(rng, [1, -1, 10, -10] as const);
      const lo = d === -1 ? 2 : d === 1 ? 1 : d === 10 ? 1 : 11;
      const hi = d === 1 ? 89 : d === -1 ? 90 : d === 10 ? 80 : 90;
      let n = int(rng, lo, hi);
      // a one-step move stays in its row: not off the end of a row
      if (d === 1 && n % 10 === 0) n -= 1;
      if (d === -1 && n % 10 === 1) n += 1;
      const target = n + d;
      const w = window(Math.min(n, target), Math.max(n, target));
      const word = STEP_WORDS[d];
      return {
        eq: `hundred step ${n}, ${d}`,
        answer: String(target),
        // slips: the other direction, the other size of step, and one off the right answer
        wrongs: g1(target, [n - d, n + (Math.abs(d) === 1 ? 10 * d : d / 10), target + 1, target - 1]),
        ar: `ما العدد الذي ${word.ar} العدد الملوّن في لوحة الأعداد؟ اكتبه في الخانة الفارغة.`,
        en: `Which number is ${word.en} the coloured number on the number chart? It goes in the empty cell.`,
        visual: chart(w.startRow, w.rows, [target], [n]),
      };
    }
  }
}
