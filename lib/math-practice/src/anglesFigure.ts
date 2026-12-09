/**
 * Figure-bearing questions for Grade 7 «العلاقات بين الزوايا» (spec 2026-12-06). Each draft is built
 * from ONE parameter set: the figure draws it, the answer is computed from it, and the stem prints
 * none of it — the givens are in the picture, the unknown is a letter on an arc.
 *
 * The answer is never `verified`: nothing has checked it (CLAUDE.md, *Things that have bitten before*).
 */
import type { AnglesFigure } from '@workspace/figure';
import { int, pick, wrongsFrom, type Draft, type Rng } from './topicKit.ts';

type D = 'easy' | 'medium' | 'hard';
type Kind = 'line' | 'vertical' | 'adjacent' | 'right' | 'x-line' | 'x-vertical';

const KINDS: Record<D, Kind[]> = {
  easy: ['line', 'vertical', 'adjacent', 'right'],
  medium: ['line', 'vertical', 'adjacent', 'right', 'x-line', 'x-line'],
  hard: ['line', 'vertical', 'adjacent', 'right', 'x-line', 'x-vertical', 'x-vertical'],
};

const deg = (ans: number, cands: number[]) =>
  wrongsFrom(`${ans}°`, cands.filter(c => Number.isInteger(c) && c > 0 && c !== ans).map(c => `${c}°`), k => `${ans + Math.abs(k)}°`);
const num = (ans: number, cands: number[]) =>
  wrongsFrom(String(ans), cands.filter(c => Number.isInteger(c) && c > 0 && c !== ans).map(String), k => String(ans + Math.abs(k)));
const lin = (a: number, b: number) => `${a === 1 ? '' : a}x+${b}`;

/** Two lines A–C and B–D crossing at O; rays go A, B, C, D counter-clockwise, so A→B = θ, B→C = 180−θ. */
const crossing = (alpha: number, theta: number, arcs: AnglesFigure['arcs']): AnglesFigure => ({
  kind: 'angles',
  vertex: 'O',
  rays: [
    { deg: alpha, label: 'A' },
    { deg: alpha + theta, label: 'B' },
    { deg: alpha + 180, label: 'C' },
    { deg: (alpha + theta + 180) % 360, label: 'D' },
  ],
  arcs,
});

/** A line A–O–C with a ray OB at θ above it. */
const onLine = (theta: number, arcs: AnglesFigure['arcs']): AnglesFigure => ({
  kind: 'angles',
  vertex: 'O',
  rays: [{ deg: 0, label: 'A' }, { deg: theta, label: 'B' }, { deg: 180, label: 'C' }],
  arcs,
});

export function anglesFigureDraft(rng: Rng, diff: D): Draft {
  const kind = pick(rng, KINDS[diff]);

  if (kind === 'line') {
    // Angles on a straight line: AOB is given, find BOC.
    const t = int(rng, 25, 155);
    const ans = 180 - t;
    return {
      eq: `line ${t}`,
      answer: `${ans}°`,
      wrongs: deg(ans, [t, 90 - t > 0 ? 90 - t : 0, 360 - t, ans + 10, ans - 10]),
      ar: 'في الشكل المجاور، النقاط A و O و C على استقامة واحدة. ما قياس الزاوية BOC؟',
      en: 'In the figure, points A, O and C lie on one straight line. What is the measure of angle BOC?',
      visual: onLine(t, [{ from: 0, to: 1, given: t }, { from: 1, to: 2, unknown: 'x' }]),
    };
  }

  if (kind === 'right') {
    // A right angle split by OB: AOB is given, find BOC.
    const t = int(rng, 20, 70);
    const ans = 90 - t;
    return {
      eq: `right ${t}`,
      answer: `${ans}°`,
      wrongs: deg(ans, [t, 180 - t, 90 + t, ans + 10, ans - 10]),
      ar: 'في الشكل المجاور، الزاوية AOC قائمة. ما قياس الزاوية BOC؟',
      en: 'In the figure, angle AOC is a right angle. What is the measure of angle BOC?',
      visual: {
        kind: 'angles',
        vertex: 'O',
        rays: [{ deg: 0, label: 'A' }, { deg: t, label: 'B' }, { deg: 90, label: 'C' }],
        arcs: [{ from: 0, to: 2, right: true }, { from: 0, to: 1, given: t }, { from: 1, to: 2, unknown: 'x' }],
      },
    };
  }

  if (kind === 'vertical' || kind === 'adjacent') {
    // Two crossing lines: AOB is given. Vertical → COD (equal); adjacent → BOC (supplementary).
    const t = int(rng, 25, 155);
    const alpha = int(rng, 8, 40);
    if (kind === 'vertical') {
      return {
        eq: `vertical ${t}`,
        answer: `${t}°`,
        wrongs: deg(t, [180 - t, 90 - t > 0 ? 90 - t : 0, 360 - t, 2 * t]),
        ar: 'في الشكل المجاور، المستقيمان AC و BD يتقاطعان في النقطة O. ما قياس الزاوية COD؟',
        en: 'In the figure, lines AC and BD cross at O. What is the measure of angle COD?',
        visual: crossing(alpha, t, [{ from: 0, to: 1, given: t }, { from: 2, to: 3, unknown: 'x' }]),
      };
    }
    const ans = 180 - t;
    return {
      eq: `adjacent ${t}`,
      answer: `${ans}°`,
      wrongs: deg(ans, [t, 90 - t > 0 ? 90 - t : 0, 360 - t, 2 * t, ans + 10]),
      ar: 'في الشكل المجاور، المستقيمان AC و BD يتقاطعان في النقطة O. ما قياس الزاوية BOC؟',
      en: 'In the figure, lines AC and BD cross at O. What is the measure of angle BOC?',
      visual: crossing(alpha, t, [{ from: 0, to: 1, given: t }, { from: 1, to: 2, unknown: 'x' }]),
    };
  }

  if (kind === 'x-line') {
    // (a·x + b1)° and (c·x + b2)° on a straight line: find x.
    for (let tries = 0; tries < 40; tries++) {
      const x = int(rng, 10, 30);
      const a = int(rng, 1, 4);
      const c = int(rng, 1, 3);
      const b1 = int(rng, 5, 20);
      const s1 = a * x + b1;
      const b2 = 180 - s1 - c * x;
      if (b2 < 1 || b2 > 60 || s1 < 25 || 180 - s1 < 25) continue;
      return {
        eq: `xline ${a},${b1},${c},${b2}`,
        answer: String(x),
        wrongs: num(x, [x + 5, x - 5, Math.round(180 / (a + c)), 180 - b1 - b2, x + 10]),
        ar: 'في الشكل المجاور، النقاط A و O و C على استقامة واحدة. ما قيمة س؟',
        en: 'In the figure, points A, O and C lie on one straight line. What is the value of x?',
        visual: onLine(s1, [{ from: 0, to: 1, expr: lin(a, b1) }, { from: 1, to: 2, expr: lin(c, b2) }]),
      };
    }
    return anglesFigureDraft(rng, 'easy');
  }

  // x-vertical: vertical angles (a·x + b1)° and (c·x + b2)° are equal; find x.
  for (let tries = 0; tries < 40; tries++) {
    const x = int(rng, 8, 25);
    const a = int(rng, 2, 4);
    const c = int(rng, 1, a - 1);
    const b1 = int(rng, 1, 15);
    const s = a * x + b1;
    const b2 = s - c * x;
    if (b2 < 1 || b2 > 90 || s < 25 || s > 155) continue;
    return {
      eq: `xvert ${a},${b1},${c},${b2}`,
      answer: String(x),
      wrongs: num(x, [x + 4, x - 4, s - b1, Math.round((s + b2) / (a + c)), x + 10]),
      ar: 'في الشكل المجاور، المستقيمان AC و BD يتقاطعان في النقطة O. ما قيمة س؟',
      en: 'In the figure, lines AC and BD cross at O. What is the value of x?',
      visual: crossing(int(rng, 8, 40), s, [{ from: 0, to: 1, expr: lin(a, b1) }, { from: 2, to: 3, expr: lin(c, b2) }]),
    };
  }
  return anglesFigureDraft(rng, 'easy');
}
