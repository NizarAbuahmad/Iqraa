/**
 * Figure-bearing questions for the Grade 1 counting lessons (spec 2026-12-06, slice 3): a number shown as tens
 * rods and ones cubes, the empty cells of a ten-frame, the circles left after some are crossed out, and the
 * squares in two groups. Each draft is built from ONE parameter set: the figure draws it and the answer is what
 * the figure's own counts determine.
 *
 * A counters figure prints nothing, so the count is the question's data and the stem holds no digit at all.
 * The cost, stated in the write-up: a student who cannot see the figure needs the question read aloud.
 *
 * The distractors are the templates' own slips (`g1`, as `early.ts` builds them), fed with the family's values.
 * The answer is never `verified` and carries no `check` (CLAUDE.md, *Things that have bitten before*).
 *
 * Imports are leaves only (`topicKit`, `@workspace/figure` types): `early.ts` imports this file.
 */
import type { CountersFigure } from '@workspace/figure';
import { int, numWrongs, type Draft, type Rng } from './topicKit.ts';

type D = 'easy' | 'medium' | 'hard';

export const COUNTERS_FAMILIES = ['tens_ones_value', 'ten_frame_rest', 'crossed_left', 'two_groups_total'] as const;
export type CountersFamily = (typeof COUNTERS_FAMILIES)[number];

/** The share of draws a hooked template turns into a figure question when the caller can show one (as the shapes: 0.4). */
export const COUNTERS_FIGURE_P = 0.4;

/** A Grade 1 option never passes 99, as `early.ts`'s `g1`. */
const g1 = (ans: number, cands: number[]) => numWrongs(ans, cands.filter(v => Number.isInteger(v) && v <= 99));

export function countersFigureDraft(rng: Rng, _diff: D, family: CountersFamily): Draft {
  switch (family) {
    case 'tens_ones_value': {
      // both digits are there to read, and they differ: the swapped number is the classic slip, and it is a different number
      const t = int(rng, 1, 9);
      let o = int(rng, 1, 9);
      while (o === t) o = int(rng, 1, 9);
      const n = 10 * t + o;
      return {
        eq: `counters tens_ones ${t}, ${o}`,
        answer: String(n),
        wrongs: g1(n, [o * 10 + t, t + o, n + 10, n - 1]),
        ar: 'ما العدد الذي يمثله الشكل؟',
        en: 'What number does the picture show?',
        visual: { kind: 'counters', mode: 'base-ten', tens: t, ones: o },
      };
    }
    case 'ten_frame_rest': {
      const m = int(rng, 3, 9);
      const rest = 10 - m;
      return {
        eq: `counters ten_frame ${m}`,
        answer: String(rest),
        wrongs: g1(rest, [m, 10, rest + 1, rest - 1]),
        ar: 'في إطار العشرة المرسوم، كم خانةً فارغةً؟',
        en: 'In the ten-frame shown, how many cells are empty?',
        visual: { kind: 'counters', mode: 'ten-frame', filled: m },
      };
    }
    case 'crossed_left': {
      // a teen minus a one-digit number that crosses ten, 3 or more crossed (as `sub_make_ten_g1`)
      const o = int(rng, 1, 8);
      const x = 10 + o;
      const y = int(rng, Math.max(o + 1, 3), 9);
      const r = x - y;
      return {
        eq: `counters crossed ${x}, ${y}`,
        answer: String(r),
        // slips: the crossed ones, one off, and counting what is left of the ten
        wrongs: g1(r, [y, r + 1, r - 1, y - o]),
        word: true,
        ar: 'في الشكل مجموعة من الدوائر، وضعنا علامة × على الدوائر التي أُخذت. كم دائرة بقيت؟',
        en: 'The figure shows a group of circles. We put a × on the circles that were taken. How many circles are left?',
        visual: { kind: 'counters', mode: 'groups', shape: 'circle', groups: [{ n: x, crossed: y }] },
      };
    }
    case 'two_groups_total': {
      // a sum past ten made by completing ten (as `add_make_ten_g1`): 6–9 and the other 3–9, 11 or more together
      const a = int(rng, 6, 9);
      const b = int(rng, Math.max(11 - a, 3), 9);
      const s = a + b;
      return {
        eq: `counters two_groups ${a}, ${b}`,
        answer: String(s),
        // slips: one group alone, one off, and the ten forgotten
        wrongs: g1(s, [a, b, s + 1, s - 1, s - 10]),
        word: true,
        ar: 'في الشكل مجموعتان من المربعات. كم مربعًا في المجموعتين معًا؟',
        en: 'The figure shows two groups of squares. How many squares are there in the two groups together?',
        visual: { kind: 'counters', mode: 'groups', shape: 'square', groups: [{ n: a }, { n: b }] },
      };
    }
  }
}
