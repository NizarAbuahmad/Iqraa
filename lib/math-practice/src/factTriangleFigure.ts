/**
 * Figure-bearing questions for the «الحقائق المترابطة» (related facts) lessons: a fact triangle with one empty corner.
 * Grade 1 draws an addition triangle (top = left + right, numbers within 20) and Grade 3 a multiplication one
 * (top = left × right, single-digit factors). The empty corner is the top (the sum or the product) or one of the bottom
 * corners (the missing addend or factor, which is the subtraction or division fact in disguise).
 *
 * Each draft is built from ONE parameter set: the figure draws it and the answer is the number the empty corner holds, which
 * is printed nowhere. The two bottom numbers always differ, so the answer is never a number the triangle prints in another
 * corner. The stems state no digit: the relation is in words and the numbers are in the picture.
 *
 * The distractors are the lesson's own slips (the other operation, a printed corner, one off). The answer is never
 * `verified` and carries no `check` (CLAUDE.md, *Things that have bitten before*).
 *
 * Imports are leaves only (`topicKit`, `@workspace/figure` types): `early.ts` imports this file.
 */
import type { FactTriangleFigure } from '@workspace/figure';
import { int, numWrongs, pick, type Draft, type Rng } from './topicKit.ts';

type D = 'easy' | 'medium' | 'hard';

export const FACT_TRIANGLE_FIGURE_P = 0.4;

/** Options that are whole numbers from 0 to 99 (a Grade 3 product of two digits stays inside). */
const opts = (ans: number, cands: number[]) => numWrongs(ans, cands.filter(v => Number.isInteger(v) && v >= 0 && v <= 99));

const STEMS = {
  add: {
    top: {
      ar: 'العدد في الزاوية العليا من مثلث الحقائق هو مجموع العددين في الزاويتين السفليتين. ما العدد الذي يوضع في الزاوية الفارغة؟',
      en: 'In a fact triangle the top number is the sum of the two bottom numbers. Which number goes in the empty corner?',
    },
    bottom: {
      ar: 'العدد في الزاوية العليا من مثلث الحقائق هو مجموع العددين في الزاويتين السفليتين. ما العدد الناقص في الزاوية الفارغة؟',
      en: 'In a fact triangle the top number is the sum of the two bottom numbers. Which missing number goes in the empty corner?',
    },
  },
  mul: {
    top: {
      ar: 'العدد في الزاوية العليا من مثلث الحقائق هو ناتج ضرب العددين في الزاويتين السفليتين. ما العدد الذي يوضع في الزاوية الفارغة؟',
      en: 'In a fact triangle the top number is the product of the two bottom numbers. Which number goes in the empty corner?',
    },
    bottom: {
      ar: 'العدد في الزاوية العليا من مثلث الحقائق هو ناتج ضرب العددين في الزاويتين السفليتين. ما العدد الناقص في الزاوية الفارغة؟',
      en: 'In a fact triangle the top number is the product of the two bottom numbers. Which missing number goes in the empty corner?',
    },
  },
} as const;

export function factTriangleDraft(rng: Rng, diff: D, op: 'add' | 'mul'): Draft {
  const max = diff === 'easy' ? 5 : diff === 'medium' ? 7 : 9;
  const a = int(rng, 2, max);
  let b = int(rng, 2, max);
  while (b === a) b = int(rng, 2, max);
  const top = op === 'add' ? a + b : a * b;
  const hidden = pick(rng, ['top', 'left', 'right'] as const);
  // `left` and `right` are the two bottom corners, in either order
  const [left, right] = rng() < 0.5 ? [a, b] : [b, a];
  const figure: FactTriangleFigure = { kind: 'fact-triangle', top, left, right, op, hidden };
  const answer = figure[hidden];
  const given = hidden === 'top' ? [left, right] : [top, hidden === 'left' ? right : left];
  const slips = op === 'add'
    ? [...given, answer + 1, answer - 1, Math.abs(left - right), top + given[1]!]
    : [...given, answer + 1, answer - 1, left + right, top - given[1]!];
  const stem = STEMS[op][hidden === 'top' ? 'top' : 'bottom'];
  return {
    eq: `fact-triangle ${op} ${top}, ${left}, ${right}, ${hidden}`,
    answer: String(answer),
    wrongs: opts(answer, slips),
    ar: stem.ar,
    en: stem.en,
    visual: figure,
  };
}
