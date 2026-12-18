/**
 * The `shape` figure: its gate and the two answer-key checks. Never repairs; every rule that fails
 * returns null and the caller shows words. A length prints as its value only when it is `given`: an
 * unknown prints a letter, never its number, which is what keeps a drawing from answering its question.
 */
import { FIGURE_LIMITS as L } from './limits.ts';
import { isLabel, isNum, isRec, type Rec } from './labels.ts';
import { numberIn } from './numberIn.ts';
import type { Len, ShapeFigure, ShapeUnit } from './types.ts';

/** One Latin letter or a question mark: what an unknown length is called on the drawing. */
const UNKNOWN_LETTER = /^(?:[A-Za-z]|\?)$/;
const LEN_KEYS = new Set(['value', 'show', 'letter']);

/** The keys a figure of each shape may carry besides `kind`, `shape` and `unit`. Anything else is refused. */
const SHAPE_KEYS = {
  rectangle: ['w', 'h', 'vertices'],
  triangle: ['base', 'height', 'foot', 'vertices'],
  'right-triangle': ['a', 'b', 'c', 'vertices'],
  circle: ['measure', 'len', 'center'],
} as const;

function resolveLen(raw: unknown): Len | null {
  if (!isRec(raw)) return null;
  for (const k of Object.keys(raw)) if (!LEN_KEYS.has(k)) return null;
  const value = raw['value'];
  if (!isNum(value) || !Number.isInteger(value) || value < 1 || value > L.maxShapeLen) return null;
  const show = raw['show'];
  if (show !== 'given' && show !== 'unknown' && show !== 'none') return null;
  const letter = raw['letter'];
  if (show === 'unknown') {
    if (typeof letter !== 'string' || !UNKNOWN_LETTER.test(letter)) return null;
    return { value, show, letter };
  }
  // Only an unknown has a name; a given or hidden length with one is a figure that says two things.
  return letter === undefined ? { value, show } : null;
}

const DIGIT = /[0-9٠-٩]/;

const ratioOk = (a: number, b: number): boolean => Math.max(a, b) / Math.min(a, b) <= L.maxShapeRatio;

/** The one letter the unknown length goes by (case-insensitive), or null when there is none. */
const unknownLetter = (lens: Len[]): string | null => lens.find(l => l.show === 'unknown')?.letter?.toLowerCase() ?? null;

function resolveVertices(raw: unknown, n: number, unknown: string | null): string[] | null {
  if (!Array.isArray(raw) || raw.length !== n) return null;
  const out: string[] = [];
  for (const v of raw) {
    if (!isLabel(v) || out.includes(v)) return null;
    // A label with a digit («C5») prints that digit beside the figure: an unknown whose value is 5 would be on the page.
    if (DIGIT.test(v)) return null;
    // A vertex called x beside a side called x is two things with one name.
    if (unknown !== null && v.toLowerCase() === unknown) return null;
    out.push(v);
  }
  return out;
}

export function resolveShape(raw: Rec): ShapeFigure | null {
  const shape = raw['shape'];
  if (shape !== 'rectangle' && shape !== 'triangle' && shape !== 'right-triangle' && shape !== 'circle') return null;
  const allowed = new Set<string>(['kind', 'shape', 'unit', ...SHAPE_KEYS[shape]]);
  for (const k of Object.keys(raw)) if (!allowed.has(k)) return null;
  const unit = raw['unit'];
  if (!(L.shapeUnits as readonly unknown[]).includes(unit)) return null;
  const u = unit as ShapeUnit;

  const lens = (...keys: string[]): Len[] | null => {
    const out: Len[] = [];
    for (const k of keys) {
      const l = resolveLen(raw[k]);
      if (!l) return null;
      out.push(l);
    }
    // A question asks one thing, and a figure with nothing given is not a question.
    if (out.filter(l => l.show === 'unknown').length > 1 || !out.some(l => l.show === 'given')) return null;
    return out;
  };
  const vertices = (n: number, ls: Len[]): { v: string[] | undefined } | null => {
    if (raw['vertices'] === undefined) return { v: undefined };
    const v = resolveVertices(raw['vertices'], n, unknownLetter(ls));
    return v ? { v } : null;
  };

  if (shape === 'rectangle') {
    const ls = lens('w', 'h');
    if (!ls || !ratioOk(ls[0]!.value, ls[1]!.value)) return null;
    const vs = vertices(4, ls);
    if (!vs) return null;
    return { kind: 'shape', shape, unit: u, w: ls[0]!, h: ls[1]!, ...(vs.v ? { vertices: vs.v } : {}) };
  }
  if (shape === 'triangle') {
    const ls = lens('base', 'height');
    if (!ls || !ratioOk(ls[0]!.value, ls[1]!.value)) return null;
    const foot = raw['foot'];
    if (foot !== undefined && (!isNum(foot) || !Number.isInteger(foot) || foot < 0 || foot > L.maxFoot)) return null;
    const vs = vertices(3, ls);
    if (!vs) return null;
    return { kind: 'shape', shape, unit: u, base: ls[0]!, height: ls[1]!, ...(foot !== undefined ? { foot: foot as number } : {}), ...(vs.v ? { vertices: vs.v } : {}) };
  }
  if (shape === 'right-triangle') {
    const ls = lens('a', 'b', 'c');
    if (!ls) return null;
    const [a, b, c] = ls as [Len, Len, Len];
    // Exact integers: a drawing to scale of sides that are not a Pythagorean triple would be a lie.
    if (!ratioOk(a.value, b.value) || a.value * a.value + b.value * b.value !== c.value * c.value) return null;
    const vs = vertices(3, ls);
    if (!vs) return null;
    return { kind: 'shape', shape, unit: u, a, b, c, ...(vs.v ? { vertices: vs.v } : {}) };
  }
  const measure = raw['measure'];
  if (measure !== 'radius' && measure !== 'diameter') return null;
  // The circle's one length is what the picture is drawn from, so it is always given: the figure has no unknown.
  const ls = lens('len');
  if (!ls) return null;
  const center = raw['center'];
  if (center !== undefined && (!isLabel(center) || DIGIT.test(center))) return null;
  return { kind: 'shape', shape: 'circle', unit: u, measure, len: ls[0]!, ...(center !== undefined ? { center } : {}) };
}

/** Every length of a shape, in drawing order. */
export function shapeLens(f: ShapeFigure): Len[] {
  switch (f.shape) {
    case 'rectangle': return [f.w, f.h];
    case 'triangle': return [f.base, f.height];
    case 'right-triangle': return [f.a, f.b, f.c];
    case 'circle': return [f.len];
  }
}

/** A key with exactly one «=» («c = 10 cm», «AB = 10», «الوتر = ١٠ سم») is judged by what follows it; anything else is left whole. */
const rhs = (a: string): string => {
  const p = a.split('=');
  return p.length === 2 ? p[1]! : a;
};
/** «6», «٦ سم», «x = 6 cm», «c = 10», «24 cm²» → the number; words → null. A unit after the number is tolerated, as «°» is for angles. */
const answerNumber = (answer: string): number | null => numberIn(rhs(answer).replace(/\s*(?:سم|م|cm|m)(?:²|\^2)?\.?\s*$/i, ''));

/**
 * Does a bare-number answer key fit the drawing? Narrow on purpose: an answer in words cannot be judged
 * and passes, and a figure with no unknown has nothing a number could disagree with. With an unknown, the
 * number must be its value.
 */
export function shapeAnswerAgrees(f: ShapeFigure, answer: string): boolean {
  const unknown = shapeLens(f).find(l => l.show === 'unknown');
  if (!unknown) return true;
  const n = answerNumber(answer);
  return n === null || n === unknown.value;
}

/**
 * A bare-number key equal to a length the figure PRINTS, when nothing in it produces that number, is the
 * answer on the page: the student reads it off instead of working it out. A rectangle's unknown side whose
 * value is that number is the counter-case that stays (a square: the printed side and the unknown side agree);
 * nowhere else is the unknown's value an excuse (a triangle of base 8 and an unknown height 8 prints its key).
 */
export function shapeLeaksAnswer(f: ShapeFigure, answer: string): boolean {
  const n = answerNumber(answer);
  if (n === null) return false;
  const lens = shapeLens(f);
  if (!lens.some(l => l.show === 'given' && l.value === n)) return false;
  return !(f.shape === 'rectangle' && lens.some(l => l.show === 'unknown' && l.value === n));
}
