/**
 * The `triangles` figure: its gate, the angle solver the layout draws from, and the two answer-key checks.
 * Never repairs; every rule that fails returns null and the caller shows words. An unknown angle prints as
 * its letter, never its number, which is what keeps a drawing from answering its question.
 *
 * The marks decide the angles. A right angle is 90; a printed measure is itself; corners that share an arc
 * count, whose opposite sides share a tick count, or whose printed measures agree are equal; the three sum
 * to 180. With at most one free quantity left the triangle is fully determined and is drawn to scale; with
 * more it is drawn with fixed plausible angles, since nothing on the page claims otherwise.
 */
import { FIGURE_LIMITS as L } from './limits.ts';
import { isLabel, isNum, isRec, type Rec } from './labels.ts';
import { numberIn } from './numberIn.ts';
import type { ShapeUnit, TriangleAngleMark, TriangleSideMark, TriangleSpec, TrianglesFigure } from './types.ts';

const UNKNOWN_LETTER = /^(?:[A-Za-z]|\?)$/;
const DIGIT = /[0-9٠-٩]/;
const SIDE_KEYS = ['ab', 'bc', 'ca'] as const;
const CORNER_KEYS = ['a', 'b', 'c'] as const;
const EPS = 1e-9;

const count = (v: unknown): 1 | 2 | 3 | null =>
  typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= L.maxMarkCount ? (v as 1 | 2 | 3) : null;
const whole = (v: unknown, max: number): number | null =>
  isNum(v) && Number.isInteger(v) && v >= 1 && v <= max ? v : null;

function resolveSide(raw: unknown): TriangleSideMark | null {
  if (!isRec(raw)) return null;
  for (const k of Object.keys(raw)) if (k !== 'ticks' && k !== 'given') return null;
  const out: TriangleSideMark = {};
  if (raw['ticks'] !== undefined) {
    const t = count(raw['ticks']);
    if (t === null) return null;
    out.ticks = t;
  }
  if (raw['given'] !== undefined) {
    const g = whole(raw['given'], L.maxShapeLen);
    if (g === null) return null;
    out.given = g;
  }
  return Object.keys(out).length > 0 ? out : null;
}

function resolveCorner(raw: unknown): TriangleAngleMark | null {
  if (!isRec(raw)) return null;
  for (const k of Object.keys(raw)) if (!['arcs', 'right', 'given', 'unknown'].includes(k)) return null;
  const out: TriangleAngleMark = {};
  if (raw['arcs'] !== undefined) {
    const a = count(raw['arcs']);
    if (a === null) return null;
    out.arcs = a;
  }
  // At most one thing is said about a corner's measure.
  const says = ['right', 'given', 'unknown'].filter(k => raw[k] !== undefined);
  if (says.length > 1) return null;
  if (raw['right'] !== undefined) {
    if (raw['right'] !== true) return null;
    out.right = true;
  }
  if (raw['given'] !== undefined) {
    const g = whole(raw['given'], L.maxTriangleAngle);
    // 90 is the right-angle square, so a drawing never prints «90°» beside a corner that could have the mark.
    if (g === null || g === 90) return null;
    out.given = g;
  }
  if (raw['unknown'] !== undefined) {
    const u = raw['unknown'] === '؟' ? '?' : raw['unknown'];
    if (typeof u !== 'string' || !UNKNOWN_LETTER.test(u)) return null;
    out.unknown = u;
  }
  return Object.keys(out).length > 0 ? out : null;
}

function resolveTriangle(raw: unknown): TriangleSpec | null {
  if (!isRec(raw)) return null;
  for (const k of Object.keys(raw)) if (!['vertices', 'sides', 'angles'].includes(k)) return null;
  const vs = raw['vertices'];
  if (!Array.isArray(vs) || vs.length !== 3) return null;
  // A label with a digit («C5») would print that digit beside the figure.
  if (!vs.every(v => isLabel(v) && !DIGIT.test(v))) return null;
  const vertices = vs as [string, string, string];
  const out: TriangleSpec = { vertices };

  if (raw['sides'] !== undefined) {
    if (!isRec(raw['sides'])) return null;
    const sides: NonNullable<TriangleSpec['sides']> = {};
    for (const k of Object.keys(raw['sides'])) {
      if (!(SIDE_KEYS as readonly string[]).includes(k)) return null;
      const m = resolveSide(raw['sides'][k]);
      if (!m) return null;
      sides[k as (typeof SIDE_KEYS)[number]] = m;
    }
    if (Object.keys(sides).length > 0) out.sides = sides;
  }
  if (raw['angles'] !== undefined) {
    if (!isRec(raw['angles'])) return null;
    const angles: NonNullable<TriangleSpec['angles']> = {};
    for (const k of Object.keys(raw['angles'])) {
      if (!(CORNER_KEYS as readonly string[]).includes(k)) return null;
      const m = resolveCorner(raw['angles'][k]);
      if (!m) return null;
      angles[k as (typeof CORNER_KEYS)[number]] = m;
    }
    if (Object.keys(angles).length > 0) out.angles = angles;
  }
  return out;
}

// ─── The solver ──────────────────────────────────────────────────────────────

export type SolvedTriangle = {
  /** Degrees at a, b, c. */
  deg: [number, number, number];
  /** True when the marks fix the triangle: every angle is known or follows from the others. */
  exact: boolean;
};

const side = (t: TriangleSpec, i: 0 | 1 | 2) => t.sides?.[SIDE_KEYS[i]!];
const corner = (t: TriangleSpec, i: 0 | 1 | 2) => t.angles?.[CORNER_KEYS[i]!];
/** The side opposite corner i: corner a is opposite bc (index 1), b opposite ca (2), c opposite ab (0). */
const OPPOSITE = [1, 2, 0] as const;

/** The measure a corner's mark states, or null when it states none (unknown, arcs only, nothing). */
function statedDeg(m: TriangleAngleMark | undefined): number | null {
  if (!m) return null;
  if (m.right) return 90;
  return m.given ?? null;
}

/**
 * The angles the marks decide, or null when they contradict each other (two measures in one equal group, a sum
 * that is not 180, a side printed with two lengths under one tick count, equal lengths under two tick counts,
 * three printed lengths that cannot close). Pure.
 */
export function solveTriangle(t: TriangleSpec): SolvedTriangle | null {
  // Equal groups over the three corners.
  const parent = [0, 1, 2];
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i]!)));
  const join = (i: number, j: number) => { parent[find(i)] = find(j); };
  for (let i = 0; i < 3; i++) {
    for (let j = i + 1; j < 3; j++) {
      const ai = corner(t, i as 0 | 1 | 2)?.arcs;
      const aj = corner(t, j as 0 | 1 | 2)?.arcs;
      if (ai !== undefined && ai === aj) join(i, j);
      const ti = side(t, OPPOSITE[i]!)?.ticks;
      const tj = side(t, OPPOSITE[j]!)?.ticks;
      if (ti !== undefined && ti === tj) join(i, j);
      const di = statedDeg(corner(t, i as 0 | 1 | 2));
      if (di !== null && di === statedDeg(corner(t, j as 0 | 1 | 2))) join(i, j);
      // Equal printed lengths: the opposite corners are equal.
      const gi = side(t, OPPOSITE[i]!)?.given;
      if (gi !== undefined && gi === side(t, OPPOSITE[j]!)?.given) join(i, j);
    }
  }

  // Tick counts and printed lengths must tell one story: one count, one length; one length, one count.
  for (let i = 0; i < 3; i++) {
    for (let j = i + 1; j < 3; j++) {
      const si = side(t, i as 0 | 1 | 2);
      const sj = side(t, j as 0 | 1 | 2);
      if (!si || !sj) continue;
      if (si.ticks !== undefined && si.ticks === sj.ticks && si.given !== undefined && sj.given !== undefined && si.given !== sj.given) return null;
      if (si.ticks !== undefined && sj.ticks !== undefined && si.ticks !== sj.ticks && si.given !== undefined && si.given === sj.given) return null;
    }
  }
  const given = SIDE_KEYS.map((_, i) => side(t, i as 0 | 1 | 2)?.given);
  if (given.every(g => g !== undefined)) {
    const [x, y, z] = given as [number, number, number];
    if (x + y <= z || y + z <= x || z + x <= y) return null;
  }

  // One value per group.
  const groups = new Map<number, { members: number[]; value: number | null }>();
  for (let i = 0; i < 3; i++) {
    const g = groups.get(find(i)) ?? { members: [], value: null };
    g.members.push(i);
    const v = statedDeg(corner(t, i as 0 | 1 | 2));
    if (v !== null) {
      if (g.value !== null && g.value !== v) return null;
      g.value = v;
    }
    groups.set(find(i), g);
  }
  const list = [...groups.values()];
  const free = list.filter(g => g.value === null);
  const known = list.filter(g => g.value !== null).reduce((s, g) => s + g.value! * g.members.length, 0);
  const remaining = 180 - known;

  const deg: [number, number, number] = [0, 0, 0];
  for (const g of list) if (g.value !== null) for (const m of g.members) deg[m] = g.value;

  if (free.length === 0) {
    return Math.abs(remaining) < EPS ? { deg, exact: true } : null;
  }
  if (remaining <= EPS) return null;
  if (free.length === 1) {
    const g = free[0]!;
    const v = remaining / g.members.length;
    for (const m of g.members) deg[m] = v;
    return { deg, exact: true };
  }
  // Under-determined: spread what is left in unequal weights, so unmarked corners never look equal.
  const weights = [0.85, 1, 1.15];
  const denom = free.reduce((s, g, i) => s + weights[i]! * g.members.length, 0);
  free.forEach((g, i) => {
    const v = (weights[i]! * remaining) / denom;
    for (const m of g.members) deg[m] = v;
  });
  return { deg, exact: false };
}

// ─── The gate ────────────────────────────────────────────────────────────────

export function resolveTriangles(raw: Rec): TrianglesFigure | null {
  for (const k of Object.keys(raw)) if (!['kind', 'unit', 'triangles'].includes(k)) return null;
  const list = raw['triangles'];
  if (!Array.isArray(list) || list.length < 1 || list.length > L.maxTriangles) return null;
  const triangles: TriangleSpec[] = [];
  for (const r of list) {
    const t = resolveTriangle(r);
    if (!t) return null;
    triangles.push(t);
  }

  // Every label names one thing: vertices across both triangles are distinct, and the unknown's letter is none of them.
  const names = triangles.flatMap(t => t.vertices.map(v => v.toLowerCase()));
  if (new Set(names).size !== names.length) return null;
  const unknowns = triangles.flatMap(t => CORNER_KEYS.map(k => t.angles?.[k]?.unknown).filter((u): u is string => u !== undefined));
  if (unknowns.length > 1) return null;
  if (unknowns[0] !== undefined && names.includes(unknowns[0].toLowerCase())) return null;

  let unit: ShapeUnit | undefined;
  if (raw['unit'] !== undefined) {
    if (!(L.shapeUnits as readonly unknown[]).includes(raw['unit'])) return null;
    unit = raw['unit'] as ShapeUnit;
  }
  const printsLength = triangles.some(t => SIDE_KEYS.some(k => t.sides?.[k]?.given !== undefined));
  // A length with no unit is a number the student has to guess the meaning of; a unit with no length is a figure saying nothing.
  if (printsLength !== (unit !== undefined)) return null;

  for (const t of triangles) {
    const solved = solveTriangle(t);
    if (!solved) return null;
    // A question asks one thing: an unknown angle the marks cannot decide is a question without an answer.
    if (CORNER_KEYS.some(k => t.angles?.[k]?.unknown !== undefined) && !solved.exact) return null;
  }
  return { kind: 'triangles', ...(unit ? { unit } : {}), triangles };
}

// ─── Answer checks ───────────────────────────────────────────────────────────

/** The unknown angle's measure, or null when the figure has no unknown. */
export function unknownAngleValue(f: TrianglesFigure): number | null {
  for (const t of f.triangles) {
    for (let i = 0; i < 3; i++) {
      if (corner(t, i as 0 | 1 | 2)?.unknown !== undefined) return solveTriangle(t)?.deg[i] ?? null;
    }
  }
  return null;
}

const rhs = (a: string): string => {
  const p = a.split('=');
  return p.length === 2 ? p[1]! : a;
};
const answerNumber = (answer: string): number | null => numberIn(rhs(answer).replace(/\s*(?:سم|م|cm|m)\.?\s*$/i, ''));

/**
 * Does a bare-number answer key fit the drawing? Narrow on purpose: an answer in words cannot be judged and
 * passes, and a figure with no unknown has nothing a number could disagree with. With an unknown, the number
 * must be its measure.
 */
export function trianglesAnswerAgrees(f: TrianglesFigure, answer: string): boolean {
  const v = unknownAngleValue(f);
  if (v === null) return true;
  const n = answerNumber(answer);
  return n === null || Math.abs(n - v) < 1e-6;
}

/**
 * A bare-number key equal to a measure the figure PRINTS, when nothing in the figure produces a number (no unknown,
 * no tick or arc relating one part to another), is read straight off the page. With an unknown, a wrong number is
 * `trianglesAnswerAgrees`' to refuse; with marks, a key such as «DE = 5» is what the ticks prove, not a leak.
 */
export function trianglesLeaksAnswer(f: TrianglesFigure, answer: string): boolean {
  const n = answerNumber(answer);
  if (n === null) return false;
  const marked = f.triangles.some(t => SIDE_KEYS.some(k => t.sides?.[k]?.ticks !== undefined) || CORNER_KEYS.some(k => t.angles?.[k]?.arcs !== undefined || t.angles?.[k]?.unknown !== undefined));
  if (marked) return false;
  return f.triangles.some(t => SIDE_KEYS.some(k => t.sides?.[k]?.given === n) || CORNER_KEYS.some(k => t.angles?.[k]?.given === n));
}
