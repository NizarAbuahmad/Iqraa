/**
 * The `angles` figure: its gate and the one consistency check the live path can make.
 * Never repairs; every rule that fails returns null and the caller shows words.
 */
import { FIGURE_LIMITS as L } from './limits.ts';
import { isLabel, isNum, isRec, type Rec } from './labels.ts';
import { chartAnswerAgrees, chartLeaksAnswer } from './chart.ts';
import { columnMultAnswerAgrees, columnMultLeaksAnswer } from './columnMult.ts';
import { circleAnswerAgrees, circleLeaksAnswer } from './circle.ts';
import { countersAnswerAgrees } from './counters.ts';
import { factTriangleAnswerAgrees } from './factTriangle.ts';
import { hundredChartAnswerAgrees, hundredChartLeaksAnswer } from './hundredChart.ts';
import { numberIn } from './numberIn.ts';
import { lineAnswerAgrees, lineLeaksAnswer } from './numberLine.ts';
import { shapeAnswerAgrees, shapeLeaksAnswer } from './shape.ts';
import { trianglesAnswerAgrees, trianglesLeaksAnswer } from './triangles.ts';
import type { AngleArc, AnglesFigure, Figure } from './types.ts';

/** The letters a label may use (`LABEL`), one of them: the name of an unknown arc. */
const UNKNOWN_LETTER = /^[A-Za-zء-غف-ي]$/u;
const LINEAR = /^([1-9])?x(?:([+-])([0-9]{1,3}))?$/;

/** `3x+5` → { a: 3, b: 5 }. Only the forms a Grade 7 book prints: `x`, `2x`, `x-10`, `3x+5`. */
export function parseLinear(src: string): { a: number; b: number } | null {
  const m = LINEAR.exec(src);
  if (!m) return null;
  const a = m[1] ? Number(m[1]) : 1;
  const b = m[3] ? (m[2] === '-' ? -1 : 1) * Number(m[3]) : 0;
  return a <= L.maxCoefficient && Math.abs(b) <= L.maxConstant ? { a, b } : null;
}

/** Degrees from ray `from` counter-clockwise to ray `to`, 0 ≤ span < 360. */
export const arcSpan = (degs: number[], arc: { from: number; to: number }): number =>
  (((degs[arc.to]! - degs[arc.from]!) % 360) + 360) % 360;

const isIndex = (v: unknown, n: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < n;

/** A blank: the vertex and exactly one ray, no arc — the starting point of a «ارسم» question, never a finished figure. */
export const isBlankAngles = (f: Figure): boolean => f.kind === 'angles' && f.rays.length === 1 && f.arcs.length === 0;

export function resolveAngles(raw: Rec, opts?: { allowBlank?: boolean }): AnglesFigure | null {
  const vertex = raw['vertex'];
  if (vertex !== undefined && !isLabel(vertex)) return null;
  const names = new Set<string>(typeof vertex === 'string' ? [vertex] : []);

  const rl = raw['rays'];
  const blank = opts?.allowBlank === true && Array.isArray(rl) && rl.length === 1 && Array.isArray(raw['arcs']) && raw['arcs'].length === 0;
  if (!Array.isArray(rl) || (!blank && rl.length < L.minRays) || rl.length > L.maxRays) return null;
  const rays: AnglesFigure['rays'] = [];
  for (const r of rl) {
    if (!isRec(r)) return null;
    const deg = r['deg'];
    if (!isNum(deg) || !Number.isInteger(deg) || deg < 0 || deg > 359) return null;
    const label = r['label'];
    if (label === undefined) {
      rays.push({ deg });
    } else {
      if (!isLabel(label) || names.has(label)) return null;
      names.add(label);
      rays.push({ deg, label });
    }
  }
  const degs = rays.map(r => r.deg);
  for (let i = 0; i < degs.length; i++) {
    for (let j = i + 1; j < degs.length; j++) {
      const d = Math.abs(degs[i]! - degs[j]!);
      if (Math.min(d, 360 - d) < L.minRaySep) return null;
    }
  }

  const al = raw['arcs'];
  // A blank is stricter than a normal figure: its one ray is named by a single letter (the brief's own test refuses «AB»).
  if (blank && rays[0]!.label !== undefined && !UNKNOWN_LETTER.test(rays[0]!.label)) return null;
  if (blank) return { kind: 'angles', ...(typeof vertex === 'string' ? { vertex } : {}), rays, arcs: [] };
  if (!Array.isArray(al) || al.length < 1 || al.length > L.maxArcs) return null;
  const arcs: AngleArc[] = [];
  const seen = new Set<string>();
  const solved = new Set<number>();
  for (const a of al) {
    if (!isRec(a)) return null;
    const from = a['from'];
    const to = a['to'];
    if (!isIndex(from, rays.length) || !isIndex(to, rays.length) || from === to) return null;
    const span = arcSpan(degs, { from, to });
    if (span < L.minRaySep || span > 180) return null;
    const key = `${from}>${to}`;
    if (seen.has(key)) return null;
    seen.add(key);

    const marks = ['given', 'expr', 'unknown', 'right'].filter(k => a[k] !== undefined);
    if (marks.length !== 1) return null;

    if (a['right'] !== undefined) {
      // The square sits at the vertex, so it may enclose other rays (a right angle split in two).
      if (a['right'] !== true || span !== 90) return null;
      arcs.push({ from, to, right: true });
      continue;
    }
    // Any other arc is the sector between two adjacent rays.
    for (let k = 0; k < rays.length; k++) {
      if (k === from || k === to) continue;
      const inside = (((degs[k]! - degs[from]!) % 360) + 360) % 360;
      if (inside > 0 && inside < span) return null;
    }

    if (a['given'] !== undefined) {
      const g = a['given'];
      // To scale: a printed measure that is not the drawn one would be a lie in the figure.
      if (!isNum(g) || !Number.isInteger(g) || g < 1 || g > 179 || g !== span) return null;
      arcs.push({ from, to, given: g });
    } else if (a['expr'] !== undefined) {
      const e = a['expr'];
      if (typeof e !== 'string') return null;
      const expr = e.replace(/\s+/g, '');
      const lin = parseLinear(expr);
      if (!lin || (span - lin.b) % lin.a !== 0) return null;
      const x = (span - lin.b) / lin.a;
      if (x < 1 || x > 180) return null;
      solved.add(x);
      arcs.push({ from, to, expr });
    } else {
      const u = a['unknown'];
      const unknown = u === '؟' ? '?' : u;
      // One letter or a question mark — never a digit or a longer label, never a name another part of the
      // figure carries, and each letter names one arc (two arcs called x would be one unknown twice).
      if (unknown !== '?' && (typeof unknown !== 'string' || !UNKNOWN_LETTER.test(unknown) || names.has(unknown))) return null;
      if (unknown !== '?') names.add(unknown as string);
      arcs.push({ from, to, unknown: unknown as string });
    }
  }
  // Every expression is the same unknown x, so they must all solve to the same one.
  if (solved.size > 1) return null;

  return {
    kind: 'angles',
    ...(typeof vertex === 'string' ? { vertex } : {}),
    rays,
    arcs,
  };
}

/**
 * Does a bare-number answer key fit the drawing? Narrow on purpose: an answer in words cannot be judged
 * and passes. A number must be one the figure can produce — an unknown arc's measure, the x its
 * expressions solve to, a measure printed on it, or the sum of the arcs.
 */
export function figureAnswerAgrees(figure: Figure, answer: string): boolean {
  if (figure.kind === 'circle') return circleAnswerAgrees(figure, answer);
  if (figure.kind === 'shape') return shapeAnswerAgrees(figure, answer);
  if (figure.kind === 'triangles') return trianglesAnswerAgrees(figure, answer);
  if (figure.kind === 'number-line') return lineAnswerAgrees(figure, answer);
  if (figure.kind === 'counters') return countersAnswerAgrees(figure, answer);
  if (figure.kind === 'chart') return chartAnswerAgrees(figure, answer);
  if (figure.kind === 'hundred-chart') return hundredChartAnswerAgrees(figure, answer);
  if (figure.kind === 'fact-triangle') return factTriangleAnswerAgrees(figure, answer);
  if (figure.kind === 'column-mult') return columnMultAnswerAgrees(figure, answer);
  if (figure.kind !== 'angles') return true;
  const n = numberIn(answer);
  if (n === null) return true;
  const degs = figure.rays.map(r => r.deg);
  const spans = figure.arcs.map(a => arcSpan(degs, a));
  const ok = new Set<number>(spans);
  ok.add(spans.reduce((s, v) => s + v, 0));
  for (const a of figure.arcs) {
    const lin = a.expr ? parseLinear(a.expr) : null;
    if (lin) ok.add((arcSpan(degs, a) - lin.b) / lin.a);
  }
  return ok.has(n);
}

/**
 * A bare-number key that is a measure the figure PRINTS, when no unknown or expression arc produces it, is the
 * answer on the page: the student reads it off instead of working it out (every arc given and nothing to solve).
 * Vertical angles are the counter-case that stays: there the unknown arc spans that very measure.
 */
export function figureLeaksAnswer(figure: Figure, answer: string): boolean {
  if (figure.kind === 'circle') return circleLeaksAnswer(figure, answer);
  if (figure.kind === 'shape') return shapeLeaksAnswer(figure, answer);
  if (figure.kind === 'triangles') return trianglesLeaksAnswer(figure, answer);
  if (figure.kind === 'number-line') return lineLeaksAnswer(figure, answer);
  // Counters print nothing, so no key can be a number the page already shows.
  if (figure.kind === 'counters') return false;
  if (figure.kind === 'chart') return chartLeaksAnswer(figure, answer);
  if (figure.kind === 'hundred-chart') return hundredChartLeaksAnswer(figure, answer);
  // A fact triangle prints no hidden corner, and a double (3 + 3) prints the same number elsewhere without giving anything away.
  if (figure.kind === 'fact-triangle') return false;
  if (figure.kind === 'column-mult') return columnMultLeaksAnswer(figure, answer);
  if (figure.kind !== 'angles') return false;
  const n = numberIn(answer);
  if (n === null) return false;
  const degs = figure.rays.map(r => r.deg);
  if (!figure.arcs.some(a => a.given === n)) return false;
  const produced = figure.arcs.some(a => {
    if (a.unknown === undefined && a.expr === undefined) return false;
    const span = arcSpan(degs, a);
    const lin = a.expr ? parseLinear(a.expr) : null;
    return span === n || (lin !== null && (span - lin.b) / lin.a === n);
  });
  return !produced;
}
