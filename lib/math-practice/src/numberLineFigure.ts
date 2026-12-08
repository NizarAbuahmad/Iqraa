/**
 * Figure-bearing questions for the Grade 1–2 number-line lessons (spec 2026-12-06, slice 3): jumps added to or
 * taken from a start (Grade 1 «الجمع / الطرح باستعمال خط الأعداد»), the midpoint and the tens of a marked line
 * and skip counting along one (Grade 2). Each draft is built from ONE parameter set: the figure draws it and
 * the answer is what the figure's own numbers determine.
 *
 * What the picture carries is not in the stem. The stems of the jump families say neither how long the jump
 * chain is nor where it starts or ends; `point_mid` and `point_tens` state no number at all; only `skip_land`
 * states a number, the size of one jump, because that is the rule of the question and not what is read off.
 * An unknown point is «؟» and never sits on an end tick (the gate refuses it: an end label would print it),
 * so each family picks values that keep it strictly inside its window and equal to no printed number.
 *
 * The distractors are the templates' own slips (`ints`, as `early.ts` builds them), fed with the family's
 * values. The answer is never `verified` and carries no `check`: nothing has checked it (CLAUDE.md,
 * *Things that have bitten before*).
 *
 * Imports are leaves only (`topicKit`, `@workspace/figure` types): `early.ts` imports this file.
 */
import type { LinePoint, NumberLineFigure } from '@workspace/figure';
import { int, numWrongs, pick, wrongsFrom, type Draft, type Rng } from './topicKit.ts';

type D = 'easy' | 'medium' | 'hard';

export const LINE_FAMILIES = [
  'jump_land_add', 'jump_land_sub', 'jump_start_add', 'jump_start_sub', 'jump_count',
  'point_mid', 'point_tens', 'skip_land',
] as const;
export type LineFamily = (typeof LINE_FAMILIES)[number];

/** The share of draws a hooked template turns into a figure question when the caller can show one (as the shapes: 0.4). */
export const LINE_FIGURE_P = 0.4;

export interface LineDraftOptions {
  /** `jump_count`: which way the jumps go (the sub lesson counts leftwards). Absent, either way at random. */
  dir?: 'left' | 'right';
  /** `skip_land`: the jump sizes the calling lesson counts in (default 5 and 10). */
  steps?: readonly number[];
  /** `skip_land`: the line ends at or below this (default 1000, the gate's own ceiling). */
  limit?: number;
  /** `skip_land`: the start is at least this (Grade 2's «تمثيل الأعداد» keeps every number three digits). */
  min?: number;
}

const span = (diff: D, a: number, b: number, c: number) => (diff === 'easy' ? a : diff === 'medium' ? b : c);
const ints = (ans: number, cands: number[]) => numWrongs(ans, cands.filter(Number.isInteger));
/** A Grade 1 line runs 0 to 20: an option off its end is no option. */
const onLine = (cands: number[]) => cands.filter(v => v >= 0 && v <= 20);
const given = (at: number): LinePoint => ({ at, show: 'given' });
const unknown = (at: number): LinePoint => ({ at, show: 'unknown', letter: '?' });
/** `n` unit jumps from `from`, to the right when `right`. */
const unitJumps = (from: number, n: number, right: boolean) =>
  Array.from({ length: n }, (_, i) => ({ from: from + (right ? i : -i), to: from + (right ? i + 1 : -(i + 1)) }));
/** The Grade 1 window: 0 to 20 by ones, its ends labelled. */
const grade1Line = (points: LinePoint[], jumps: { from: number; to: number }[]): NumberLineFigure =>
  ({ kind: 'number-line', from: 0, to: 20, step: 1, labels: 'ends', points, jumps });

/**
 * A start and a jump count the template's own ranges allow (a 6–12 and b 3–8 to add, a 8–19 and b 3–8 to take
 * away), kept off every number the line prints: neither the landing nor b is an end label (0, 20) or the start,
 * and `distinctB` also keeps b off the landing, for the question that asks for b.
 */
function startAndCount(rng: Rng, add: boolean, distinctB = false): { a: number; b: number; r: number } {
  for (;;) {
    const a = add ? int(rng, 6, 12) : int(rng, 8, 19);
    const b = add ? int(rng, 3, Math.min(8, 20 - a)) : int(rng, 3, Math.min(8, a - 1));
    const r = add ? a + b : a - b;
    if (r === 0 || r === 20 || b === a || b === 0 || b === 20) continue;
    if (distinctB && b === r) continue;
    return { a, b, r };
  }
}

const LAND_AR = 'ابدأ من النقطة المعلومة على خط الأعداد. قفزاتك مرسومة. عند أي عدد انتهت القفزات؟';
const LAND_EN = 'Start at the marked point on the number line. The jumps are drawn. Which number do the jumps end at?';
const START_AR = 'على خط الأعداد قفزات انتهت عند النقطة المعلومة. من أي عدد بدأت؟';
const START_EN = 'On the number line, the jumps ended at the marked point. Which number did they start from?';
const COUNT_AR = 'كم قفزة (قفزة واحدة لكل وحدة) بين النقطتين المعلومتين؟';
const COUNT_EN = 'How many jumps (one jump for each unit) are there between the two marked points?';
const POINT_AR = 'ما العدد الذي تدل عليه النقطة المُعلَّمة بـ «؟» على خط الأعداد؟';
const POINT_EN = 'What number is the point marked ? on the number line?';

/**
 * Options for a line marked in tens: the candidates the child could plausibly pick, never an end label (printed
 * on the page) and never off the tick grid by anything but a half tick or a digit slip. When the candidates run
 * out the fill walks the ticks themselves. Not every option is a tick the child could read off the line (a half
 * step and a digit swap are offered too): they are acceptable wrong answers, not readings of the drawing.
 */
function gridWrongs(ans: number, cands: number[], step: number, ends: number[]): string[] {
  const ok = (v: number) => Number.isInteger(v) && v >= 0 && !ends.includes(v);
  return wrongsFrom(String(ans), cands.filter(ok), k => (ok(ans + step * k) ? String(ans + step * k) : ''));
}

export function lineFigureDraft(rng: Rng, diff: D, family: LineFamily, opts: LineDraftOptions = {}): Draft {
  switch (family) {
    case 'jump_land_add':
    case 'jump_land_sub': {
      const add = family === 'jump_land_add';
      const { a, b, r } = startAndCount(rng, add);
      return {
        eq: `line ${family} ${a}, ${b}`,
        answer: String(r),
        // slips: the other operation, one too many or too few, and the start itself
        wrongs: ints(r, onLine([add ? a - b : a + b, r + 1, r - 1, a])),
        ar: LAND_AR,
        en: LAND_EN,
        visual: grade1Line([given(a), unknown(r)], unitJumps(a, b, add)),
      };
    }
    case 'jump_start_add':
    case 'jump_start_sub': {
      const add = family === 'jump_start_add';
      const { a, b, r } = startAndCount(rng, add);
      return {
        eq: `line ${family} ${a}, ${b}`,
        answer: String(a),
        // slips: jumping the wrong way from the landing, one off, and the landing itself
        wrongs: ints(a, onLine([add ? r + b : r - b, a + 1, a - 1, r])),
        ar: START_AR,
        en: START_EN,
        visual: grade1Line([unknown(a), given(r)], unitJumps(a, b, add)),
      };
    }
    case 'jump_count': {
      const right = (opts.dir ?? (rng() < 0.5 ? 'right' : 'left')) === 'right';
      const { a, b, r } = startAndCount(rng, right, true);
      return {
        eq: `line jump_count ${a}, ${r}`,
        answer: String(b),
        // slips: counting the ticks instead of the jumps, or reading a point as the count
        wrongs: ints(b, onLine([b + 1, b - 1, r, a])),
        ar: COUNT_AR,
        en: COUNT_EN,
        visual: grade1Line([given(a), given(r)], unitJumps(a, b, right)),
      };
    }
    case 'point_mid': {
      // the template's own numbers: a gap of 2, 4, 6 or 8 tens, so the midpoint is a tick
      const a = 10 * int(rng, 10, span(diff, 40, 70, 90));
      const gap = 20 * int(rng, 1, 4);
      const mid = a + gap / 2;
      return {
        eq: `line point_mid ${a}, ${gap}`,
        answer: String(mid),
        // slips: the neighbouring ticks (on a short line those are the ends, so a half tick), the digits swapped
        wrongs: gridWrongs(mid, [mid + 10, mid - 10, mid + 5, mid - 5, 100 * Math.floor(mid / 100) + ((mid % 100) / 10)], 10, [a, a + gap]),
        ar: POINT_AR,
        en: POINT_EN,
        visual: { kind: 'number-line', from: a, to: a + gap, step: 10, labels: 'ends', points: [unknown(mid)] },
      };
    }
    case 'point_tens': {
      // a line from one hundred to the next, marked in tens; the point is j tens in (3–9, so never on an end)
      const a = 100 * int(rng, 1, 8);
      const j = int(rng, 3, 9);
      const v = a + 10 * j;
      return {
        eq: `line point_tens ${a}, ${j}`,
        answer: String(v),
        // slips: the tens read as ones, a tick too far or too few, and counting from the other end
        wrongs: gridWrongs(v, [a + j, a + 10 * (j + 1), a + 10 * (j - 1), a + 100 - 10 * j], 10, [a, a + 100]),
        ar: POINT_AR,
        en: POINT_EN,
        visual: { kind: 'number-line', from: a, to: a + 100, step: 10, labels: 'ends', points: [unknown(v)] },
      };
    }
    case 'skip_land': {
      const steps = opts.steps ?? [5, 10];
      const limit = Math.min(opts.limit ?? 1000, 1000);
      const min = opts.min ?? 0;
      for (;;) {
        const s = pick(rng, steps);
        const j = int(rng, 3, 5);
        // 1–3 ticks of room after the landing (the unknown is never on the end, and the end label must not give the
        // answer away as «end − the stated size»), and the line stays inside the grade's numbers
        const after = int(rng, 1, 3);
        const lo = Math.ceil(min / s);
        const hi = Math.floor((limit - (j + after) * s) / s);
        if (hi < lo) continue;
        const a = s * int(rng, lo, hi);
        const r = a + j * s;
        // 1–3 ticks of room before the start, as many as the grade's numbers leave (none when the start is at the floor)
        const room = Math.min(3, Math.floor((a - min) / s));
        const from = a - (room >= 1 ? int(rng, 1, room) : 0) * s;
        const to = r + after * s;
        // the size is stated in the stem, so it must be no number the figure draws as the thing to read
        if ([j, a, r, from, to].includes(s)) continue;
        const jumps = Array.from({ length: j }, (_, i) => ({ from: a + i * s, to: a + (i + 1) * s }));
        return {
          eq: `line skip_land ${from}, ${to}, ${a}, ${s}, ${j}`,
          answer: String(r),
          wrongs: ints(r, [r + s, r - s, a + j, a + s].filter(v => v >= 0 && v <= 1000)),
          ar: `ابدأ من النقطة المعلومة. قفزاتك مرسومة، طول كل قفزة ${s}. عند أي عدد وصلت؟`,
          en: `Start at the marked point. The jumps are drawn; each jump is ${s} long. Which number do you reach?`,
          visual: { kind: 'number-line', from, to, step: s, labels: 'ends', points: [given(a), unknown(r)], jumps },
        };
      }
    }
  }
}
