/**
 * The `angles` figure: its gate and the one consistency check the live path can make.
 * Never repairs; every rule that fails returns null and the caller shows words.
 */
import { FIGURE_LIMITS as L } from './limits.ts';
import { isLabel, isNum, isRec, type Rec } from './labels.ts';
import type { AngleArc, AnglesFigure, Figure } from './types.ts';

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

export function resolveAngles(raw: Rec): AnglesFigure | null {
  const vertex = raw['vertex'];
  if (vertex !== undefined && !isLabel(vertex)) return null;
  const names = new Set<string>(typeof vertex === 'string' ? [vertex] : []);

  const rl = raw['rays'];
  if (!Array.isArray(rl) || rl.length < L.minRays || rl.length > L.maxRays) return null;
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
      // A letter or a question mark — never a digit, never a name another part of the figure carries.
      if (unknown !== '?' && (!isLabel(unknown) || names.has(unknown))) return null;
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

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const latinDigits = (s: string) => s.replace(/[٠-٩]/g, d => String(ARABIC_DIGITS.indexOf(d)));

/** «١٣٠°», «x = 15», «130» → the one number the answer is, or null when it is words. */
function numberIn(answer: string): number | null {
  const t = latinDigits(answer).replace(/[°\s]/g, '').replace(/^[xXس]=/, '');
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : null;
}

/**
 * Does a bare-number answer key fit the drawing? Narrow on purpose: an answer in words cannot be judged
 * and passes. A number must be one the figure can produce — an unknown arc's measure, the x its
 * expressions solve to, a measure printed on it, or the sum of the arcs.
 */
export function figureAnswerAgrees(figure: Figure, answer: string): boolean {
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
