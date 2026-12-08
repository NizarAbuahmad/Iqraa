/**
 * Figure-bearing questions for the plane-shape lessons (spec 2026-12-07, slice 2): the perimeter and area of a
 * rectangle (Grades 3–4), the area of a triangle (Grade 6), the circle's circumference and area (Grade 7) and
 * Pythagoras (Grade 8). Each draft is built from ONE parameter set: the figure draws it and the answer is
 * computed from the figure's own lengths. A length is printed only when it is `given`; the unknown is a letter.
 *
 * The distractors are the lessons' own (`pos`, `piOpts`, the same slips the written templates offer), fed with
 * the family's values. The answer is never `verified` and carries no `check`: nothing has checked it
 * (CLAUDE.md, *Things that have bitten before*).
 *
 * Imports are leaves only (`topicKit`, `@workspace/figure`): `geometry.ts` imports this file.
 */
import type { Len, ShapeFigure } from '@workspace/figure';
import { int, pick, wrongsFrom, type Draft, type Rng } from './topicKit.ts';

type D = 'easy' | 'medium' | 'hard';

export const SHAPE_FAMILIES = [
  'rect_perimeter', 'rect_area', 'rect_missing',
  'triangle_area', 'triangle_height',
  'pythagoras_hyp', 'pythagoras_leg',
  'circle_circumference', 'circle_area',
] as const;
export type ShapeFamily = (typeof SHAPE_FAMILIES)[number];

/** Positive whole-number options: the same builder `geometry.ts` uses. */
export const pos = (ans: number, cands: number[]) =>
  wrongsFrom(String(ans), cands.filter(c => Number.isInteger(c) && c > 0).map(String), k => String(ans + Math.abs(k)));
export const PI = (k: number) => (k === 1 ? 'π' : `${k}π`);
export const piOpts = (ans: number, cands: number[]) =>
  wrongsFrom(PI(ans), cands.filter(c => Number.isInteger(c) && c > 0).map(PI), k => PI(ans + Math.abs(k)));

/** The Pythagorean triples the Grade 8 lesson draws from (a, b the legs, c the hypotenuse). */
export const PYTH_TRIPLES: Array<[number, number, number]> = [[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25], [6, 8, 10], [9, 12, 15], [20, 21, 29]];

/** The share of draws a hooked template turns into a figure question when the caller can show one (as the angles hook: 0.4–0.5). */
export const SHAPE_FIGURE_P = 0.4;

const span = (diff: D, a: number, b: number, c: number) => (diff === 'easy' ? a : diff === 'medium' ? b : c);
const given = (value: number): Len => ({ value, show: 'given' });
const unknown = (value: number, letter = 'x'): Len => ({ value, show: 'unknown', letter });
/** The gate refuses a rectangle or triangle whose long side is more than six times its short one. */
const MAX_RATIO = 6;

/** Two different sides in [2, max], never more than six times apart, so the gate takes the rectangle. */
function sides(rng: Rng, max: number): [number, number] {
  const hi = Math.max(max, 3);
  const w = int(rng, 3, hi);
  const lo = Math.max(2, Math.ceil(w / MAX_RATIO));
  const top = Math.min(hi, MAX_RATIO * w);
  let h = int(rng, lo, top - 1);
  if (h >= w) h += 1;
  return [w, h];
}

/** A triangle's base and height, as `triangleArea` draws them, with the base made even when the product is odd. */
function baseHeight(rng: Rng, diff: D): [number, number] {
  const h = int(rng, 3, span(diff, 10, 14, 20));
  const b = int(rng, Math.max(4, Math.ceil(h / MAX_RATIO)), Math.min(span(diff, 12, 18, 24), MAX_RATIO * h));
  // b + 1 stays within six times h: b is odd here (h is odd too), and 6h is even.
  return [(b * h) % 2 === 0 ? b : b + 1, h];
}

const rect = (w: Len, h: Len): ShapeFigure => ({ kind: 'shape', shape: 'rectangle', unit: 'cm', w, h });

export interface ShapeDraftOptions {
  /** The largest rectangle side the calling template draws for this grade and difficulty. */
  max?: number;
}

export function shapeFigureDraft(rng: Rng, diff: D, family: ShapeFamily, opts: ShapeDraftOptions = {}): Draft {
  switch (family) {
    case 'rect_perimeter': {
      const [w, h] = sides(rng, opts.max ?? 12);
      const a = 2 * (w + h);
      return {
        eq: `shape perimeter ${w}, ${h}`,
        answer: String(a),
        wrongs: pos(a, [w + h, w * h, 2 * w + h, a + 2]),
        ar: 'ما محيط المستطيل المرسوم في الشكل؟',
        en: 'What is the perimeter of the rectangle in the figure?',
        visual: rect(given(w), given(h)),
      };
    }
    case 'rect_area': {
      const [w, h] = sides(rng, opts.max ?? 12);
      const a = w * h;
      return {
        eq: `shape area ${w}, ${h}`,
        answer: String(a),
        wrongs: pos(a, [2 * (w + h), w + h, a + w, a - h]),
        ar: 'ما مساحة المستطيل في الشكل؟',
        en: 'What is the area of the rectangle in the figure?',
        visual: rect(given(w), given(h)),
      };
    }
    case 'rect_missing': {
      // The perimeter is in the stem, one side is in the picture, the other is the letter.
      const [w, h] = sides(rng, opts.max ?? 12);
      const P = 2 * (w + h);
      return {
        eq: `shape missing ${w}, ${h}`,
        answer: String(h),
        wrongs: pos(h, [P - w, P / 2 + w, P - 2 * w, h + w]),
        // The side is «؟» in the drawing, so the stem asks for «the unknown side» rather than naming a letter.
        ar: `محيط المستطيل في الشكل ${P} سم. ما طول الضلع المجهول؟`,
        en: `The perimeter of the rectangle in the figure is ${P} cm. What is the length of the unknown side?`,
        visual: rect(given(w), unknown(h, '?')),
      };
    }
    case 'triangle_area': {
      const [b, h] = baseHeight(rng, diff);
      const a = (b * h) / 2;
      return {
        eq: `shape tri area ${b}, ${h}`,
        answer: String(a),
        wrongs: pos(a, [b * h, b + h, a + h, 2 * (b + h)]),
        ar: 'ما مساحة المثلث في الشكل؟',
        en: 'What is the area of the triangle in the figure?',
        visual: { kind: 'shape', shape: 'triangle', unit: 'cm', base: given(b), height: given(h), foot: int(rng, 20, 80) },
      };
    }
    case 'triangle_height': {
      const [b0, h] = baseHeight(rng, diff);
      // The answer is the height: a base of the same length would print it. +2 keeps the product even and the ratio inside 6:1.
      const b = b0 === h ? b0 + 2 : b0;
      const a = (b * h) / 2;
      return {
        eq: `shape tri height ${b}, ${h}`,
        answer: String(h),
        // Slips: the area itself (no ×2, no ÷base), twice it, half of it, and a height one off.
        wrongs: pos(h, [a, 2 * a, a / 2, h + 1, h - 1]),
        ar: `مساحة المثلث في الشكل ${a} سم². ما قيمة س؟`,
        en: `The area of the triangle in the figure is ${a} cm². What is x?`,
        visual: { kind: 'shape', shape: 'triangle', unit: 'cm', base: given(b), height: unknown(h), foot: int(rng, 20, 80) },
      };
    }
    case 'pythagoras_hyp': {
      const [a, b, c] = pick(rng, PYTH_TRIPLES);
      const [p, q] = rng() < 0.5 ? [a, b] : [b, a];
      return {
        eq: `shape hyp ${p}, ${q}`,
        answer: String(c),
        wrongs: pos(c, [a + b, b - a, a * b, c + 1]),
        ar: 'ما قيمة س؟',
        en: 'Find x.',
        visual: { kind: 'shape', shape: 'right-triangle', unit: 'cm', a: given(p), b: given(q), c: unknown(c) },
      };
    }
    case 'pythagoras_leg': {
      const [a, b, c] = pick(rng, PYTH_TRIPLES);
      // Which leg lies along the bottom is random; the unknown is the other one.
      const [p, q] = rng() < 0.5 ? [a, b] : [b, a];
      const horizontalUnknown = rng() < 0.5;
      const [known, missing] = horizontalUnknown ? [q, p] : [p, q];
      return {
        eq: `shape leg ${p}, ${q}, ${horizontalUnknown ? 'a' : 'b'}`,
        answer: String(missing),
        wrongs: pos(missing, [c - known, c + known, c * known, missing + 1]),
        ar: 'ما قيمة س؟',
        en: 'Find x.',
        visual: {
          kind: 'shape', shape: 'right-triangle', unit: 'cm',
          a: horizontalUnknown ? unknown(p) : given(p),
          b: horizontalUnknown ? given(q) : unknown(q),
          c: given(c),
        },
      };
    }
    case 'circle_circumference':
    case 'circle_area': {
      const r = int(rng, 2, span(diff, 9, 15, 25));
      const measure = rng() < 0.5 ? 'radius' : 'diameter';
      const len = measure === 'radius' ? r : 2 * r;
      const visual: ShapeFigure = { kind: 'shape', shape: 'circle', unit: 'cm', measure, len: given(len) };
      if (family === 'circle_circumference') {
        return {
          eq: `shape circumference ${measure} ${len}`,
          answer: PI(2 * r),
          wrongs: piOpts(2 * r, measure === 'radius' ? [r, r * r, 4 * r, r + 2] : [r, r * r, 4 * r, 4 * r * r]),
          ar: 'ما محيط الدائرة في الشكل؟ (اترك الإجابة بدلالة π)',
          en: 'What is the circumference of the circle in the figure? (Leave your answer in terms of π)',
          visual,
        };
      }
      return {
        eq: `shape circle area ${measure} ${len}`,
        answer: PI(r * r),
        wrongs: piOpts(r * r, measure === 'radius' ? [2 * r, r, 4 * r * r, r * r + r] : [4 * r * r, 2 * r, r, 2 * r * r]),
        ar: 'ما مساحة الدائرة في الشكل؟ (اترك الإجابة بدلالة π)',
        en: 'What is the area of the circle in the figure? (Leave your answer in terms of π)',
        visual,
      };
    }
  }
}
