/**
 * The one gate every drawn figure passes: when the model writes it, when the API
 * hands it to a student, when a card is built. It never repairs — a figure
 * outside the limits is refused whole and the caller shows words, as
 * `resolveSlideLayout` does for slide diagrams.
 *
 * A label can never hold a value (1–3 letters, optionally one digit and a
 * prime), which is what stops a drawing giving a question's answer away.
 */
import { compileExpression } from './expression.ts';
import type { FactTriangle, Figure, FunctionGraph, HundredChart, NumberLine, PlaneFigure, TenFrame, VectorsFigure } from './types.ts';

export const FIGURE_LIMITS = {
  maxFunctions: 3,
  maxExprChars: 60,
  maxPoints: 4,
  maxVectors: 5,
  maxXWidth: 40,
  maxXAbs: 50,
  maxYHeight: 200,
  maxYAbs: 1000,
  maxCoord: 12,
  maxBytes: 1500,
  samples: 200,
  minFiniteShare: 0.8,
  /** Narrower than this a domain has no readable grid and no visible curve. */
  minXWidth: 0.5,
  minYHeight: 0.1,
  /** A sample this large cannot be laid out or labelled; the figure is refused. */
  maxSampleAbs: 1e9,
  /** Early grades. A line shows 6–21 ticks at a step of 1, 2, 5 or 10, up to 100. */
  lineSteps: [1, 2, 5, 10],
  lineMinTicks: 6,
  lineMaxTicks: 21,
  lineMaxJumps: 10,
  lineMaxValue: 100,
  frameMaxFrames: 2,
  chartMaxRows: 10,
  chartMaxHidden: 10,
  chartMaxShaded: 20,
  chartMaxArrows: 6,
  triangleMax: 144,
} as const;

const L = FIGURE_LIMITS;
// U+0640 (tatweel) sits inside ء-ي; it is a stretch mark, not a letter, so it is left out.
const LABEL = /^[A-Za-zء-غف-ي]{1,3}[0-9]?['′]?$/u;
// Short number words: a label of one would hand the answer over. Longer ones
// already fail the three-letter cap.
const NUMBER_WORDS = new Set([
  'one', 'two', 'six', 'ten',
  'صفر', 'ستة', 'سبع', 'تسع', 'عشر', 'خمس', 'ثمن', 'ثلث', 'ربع', 'نصف', 'مئة', 'ألف', 'الف',
]);
const isNumberWord = (label: string): boolean => NUMBER_WORDS.has(label.replace(/[0-9'′]+$/u, '').toLowerCase());

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => !!v && typeof v === 'object' && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isPair = (v: unknown): v is [number, number] => Array.isArray(v) && v.length === 2 && isNum(v[0]) && isNum(v[1]);
const isLabel = (v: unknown): v is string => typeof v === 'string' && LABEL.test(v) && !isNumberWord(v);
const half = (v: number) => Math.round(v * 2) / 2 + 0;
const onHalfGrid = (v: number) => Math.abs(v) <= L.maxCoord && Math.abs(v * 2 - Math.round(v * 2)) < 1e-9;

function resolveGraph(raw: Rec): FunctionGraph | null {
  const fns = raw['functions'];
  if (!Array.isArray(fns) || fns.length < 1 || fns.length > L.maxFunctions) return null;
  const functions: FunctionGraph['functions'] = [];
  const compiled: ((x: number) => number | null)[] = [];
  const labels = new Set<string>();
  const exprs = new Set<string>();
  for (const f of fns) {
    if (!isRec(f) || typeof f['expr'] !== 'string') return null;
    const expr = f['expr'].trim();
    if (expr.length < 1 || expr.length > L.maxExprChars) return null;
    // Twice the same curve would put two labels on one pixel.
    if (exprs.has(expr)) return null;
    exprs.add(expr);
    const fn = compileExpression(expr);
    if (!fn) return null;
    compiled.push(fn);
    const label = f['label'];
    if (label === undefined) {
      functions.push({ expr });
    } else {
      if (!isLabel(label) || labels.has(label)) return null;
      labels.add(label);
      functions.push({ expr, label });
    }
  }

  const xr = raw['x'];
  if (!isPair(xr)) return null;
  const [x0, x1] = xr;
  if (!(x1 > x0) || x1 - x0 < L.minXWidth || x1 - x0 > L.maxXWidth || Math.abs(x0) > L.maxXAbs || Math.abs(x1) > L.maxXAbs) return null;

  const dx = (x1 - x0) / (L.samples - 1);
  for (const fn of compiled) {
    let finite = 0;
    for (let i = 0; i < L.samples; i++) {
      const y = fn(x0 + i * dx);
      if (y !== null && Number.isFinite(y)) {
        if (Math.abs(y) > L.maxSampleAbs) return null;
        finite++;
      }
    }
    if (finite / L.samples < L.minFiniteShare) return null;
  }

  let y: [number, number] | undefined;
  if (raw['y'] !== undefined) {
    const yr = raw['y'];
    if (!isPair(yr)) return null;
    const [y0, y1] = yr;
    if (!(y1 > y0) || y1 - y0 < L.minYHeight || y1 - y0 > L.maxYHeight || Math.abs(y0) > L.maxYAbs || Math.abs(y1) > L.maxYAbs) return null;
    y = [y0, y1];
  }

  const points: NonNullable<FunctionGraph['points']> = [];
  if (raw['points'] !== undefined) {
    const list = raw['points'];
    if (!Array.isArray(list) || list.length > L.maxPoints) return null;
    for (const p of list) {
      if (!isRec(p)) return null;
      const at = p['at'];
      const label = p['label'];
      if (!isNum(at) || at < x0 || at > x1 || !isLabel(label)) return null;
      const on = p['on'] === undefined ? 0 : p['on'];
      if (typeof on !== 'number' || !Number.isInteger(on) || on < 0 || on >= compiled.length) return null;
      const py = compiled[on]!(at);
      if (py === null || !Number.isFinite(py)) return null;
      // A point the drawn range would cut off is a question naming a point the picture lacks.
      if (y && (py < y[0] || py > y[1])) return null;
      points.push({ at, label, on });
    }
  }

  return {
    kind: 'function-graph',
    functions,
    x: [x0, x1],
    ...(y ? { y } : {}),
    ...(points.length > 0 ? { points } : {}),
  };
}

function resolveVectors(raw: Rec): VectorsFigure | null {
  const list = raw['vectors'];
  if (!Array.isArray(list) || list.length < 1 || list.length > L.maxVectors) return null;
  const vectors: VectorsFigure['vectors'] = [];
  const labels = new Set<string>();
  const seen = new Set<string>();
  for (const v of list) {
    if (!isRec(v)) return null;
    const from = v['from'];
    const to = v['to'];
    if (!isPair(from) || !isPair(to)) return null;
    if (![...from, ...to].every(onHalfGrid)) return null;
    // Half-units on output, so 1.0000000001 (accepted within 1e-9) is stored as 1.
    const f: [number, number] = [half(from[0]), half(from[1])];
    const t: [number, number] = [half(to[0]), half(to[1])];
    if (f[0] === t[0] && f[1] === t[1]) return null;
    const key = `${f[0]},${f[1]}>${t[0]},${t[1]}`;
    if (seen.has(key)) return null;
    seen.add(key);
    const label = v['label'];
    if (label === undefined) {
      vectors.push({ from: f, to: t });
    } else {
      if (!isLabel(label) || labels.has(label)) return null;
      labels.add(label);
      vectors.push({ from: f, to: t, label });
    }
  }
  const components = raw['components'];
  if (components !== undefined && typeof components !== 'boolean') return null;
  return { kind: 'vectors', vectors, ...(components === true ? { components: true } : {}) };
}

/** `question`: a student's paper (a fact triangle must hide a corner). `teaching`: explanations and worked examples. */
export type EarlyRole = 'question' | 'teaching';

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);

/** A figure with a key the gate does not know is refused whole: «hide» for «hidden» would otherwise print the answer. */
const onlyKeys = (r: Rec, keys: readonly string[]): boolean => Object.keys(r).every(k => keys.includes(k));

/** An optional list of distinct integers that each pass `ok`; null when anything is off. */
function intList(v: unknown, max: number, ok: (n: number) => boolean): number[] | null {
  if (v === undefined) return [];
  if (!Array.isArray(v) || v.length > max) return null;
  const out: number[] = [];
  for (const x of v) {
    if (!isInt(x) || !ok(x) || out.includes(x)) return null;
    out.push(x);
  }
  return out;
}

function resolveNumberLine(raw: Rec): NumberLine | null {
  if (!onlyKeys(raw, ['kind', 'from', 'to', 'step', 'start', 'jumps'])) return null;
  const { from, to, step } = raw;
  if (!isInt(from) || !isInt(to) || !isInt(step)) return null;
  if (!(L.lineSteps as readonly number[]).includes(step)) return null;
  if (from < 0 || to > L.lineMaxValue || to <= from || (to - from) % step !== 0) return null;
  const ticks = (to - from) / step + 1;
  if (ticks < L.lineMinTicks || ticks > L.lineMaxTicks) return null;
  const onLine = (v: number) => v >= from && v <= to && (v - from) % step === 0;
  let start: number | undefined;
  if (raw['start'] !== undefined) {
    if (!isInt(raw['start']) || !onLine(raw['start'])) return null;
    start = raw['start'];
  }
  const jumps: { from: number; by: number }[] = [];
  if (raw['jumps'] !== undefined) {
    const list = raw['jumps'];
    if (!Array.isArray(list) || list.length > L.lineMaxJumps) return null;
    let at = start;
    for (const j of list) {
      if (!isRec(j) || !onlyKeys(j, ['from', 'by']) || !isInt(j['from']) || !isInt(j['by']) || j['by'] === 0) return null;
      const land = j['from'] + j['by'];
      if (!onLine(j['from']) || !onLine(land)) return null;
      if (at !== undefined && j['from'] !== at) return null;
      jumps.push({ from: j['from'], by: j['by'] });
      at = land;
    }
  }
  if (start === undefined && jumps.length > 0) start = jumps[0]!.from;
  return { kind: 'number-line', from, to, step, ...(start !== undefined ? { start } : {}), ...(jumps.length > 0 ? { jumps } : {}) };
}

function resolveTenFrame(raw: Rec): TenFrame | null {
  if (!onlyKeys(raw, ['kind', 'frames'])) return null;
  const list = raw['frames'];
  if (!Array.isArray(list) || list.length < 1 || list.length > L.frameMaxFrames) return null;
  const frames: TenFrame['frames'] = [];
  for (const f of list) {
    if (!isRec(f) || !onlyKeys(f, ['filled', 'added']) || !isInt(f['filled']) || !isInt(f['added'])) return null;
    if (f['filled'] < 0 || f['added'] < 0 || f['filled'] + f['added'] > 10) return null;
    frames.push({ filled: f['filled'], added: f['added'] });
  }
  return { kind: 'ten-frame', frames };
}

function resolveHundredChart(raw: Rec): HundredChart | null {
  if (!onlyKeys(raw, ['kind', 'startRow', 'rows', 'hidden', 'shaded', 'arrows'])) return null;
  const { startRow, rows } = raw;
  if (!isInt(startRow) || !isInt(rows) || startRow < 0 || rows < 1 || startRow + rows > L.chartMaxRows) return null;
  const lo = startRow * 10 + 1;
  const hi = (startRow + rows) * 10;
  const inWindow = (n: number) => n >= lo && n <= hi;
  const hidden = intList(raw['hidden'], L.chartMaxHidden, inWindow);
  const shaded = intList(raw['shaded'], L.chartMaxShaded, inWindow);
  if (!hidden || !shaded) return null;
  const arrows: HundredChart['arrows'] = [];
  if (raw['arrows'] !== undefined) {
    const list = raw['arrows'];
    if (!Array.isArray(list) || list.length > L.chartMaxArrows) return null;
    for (const a of list) {
      if (!isRec(a) || !onlyKeys(a, ['from', 'by']) || !isInt(a['from']) || !isInt(a['by'])) return null;
      if (![1, -1, 10, -10].includes(a['by']) || !inWindow(a['from']) || !inWindow(a['from'] + a['by'])) return null;
      arrows.push({ from: a['from'], by: a['by'] });
    }
  }
  return { kind: 'hundred-chart', startRow, rows, hidden, shaded, arrows };
}

function resolveFactTriangle(raw: Rec, role: EarlyRole): FactTriangle | null {
  if (!onlyKeys(raw, ['kind', 'top', 'left', 'right', 'op', 'hidden'])) return null;
  const { top, left, right } = raw;
  if (!isInt(top) || !isInt(left) || !isInt(right)) return null;
  if ([top, left, right].some(v => v < 0 || v > L.triangleMax)) return null;
  const op = raw['op'] === undefined || raw['op'] === 'add' ? 'add' : raw['op'] === 'mul' ? 'mul' : null;
  if (!op) return null;
  if (op === 'add' ? top !== left + right : left < 1 || right < 1 || top !== left * right) return null;
  const hidden = raw['hidden'];
  if (hidden !== undefined && hidden !== 'top' && hidden !== 'left' && hidden !== 'right') return null;
  if (role === 'question' && hidden === undefined) return null;
  return { kind: 'fact-triangle', top, left, right, op, ...(hidden ? { hidden } : {}) };
}

export function resolveFigure(raw: unknown): PlaneFigure | null;
export function resolveFigure(raw: unknown, opts: { early: EarlyRole }): Figure | null;
export function resolveFigure(raw: unknown, opts?: { early?: EarlyRole }): Figure | null {
  try {
    if (!isRec(raw)) return null;
    const kind = raw['kind'];
    const early = opts?.early;
    const out: Figure | null = kind === 'function-graph' ? resolveGraph(raw)
      : kind === 'vectors' ? resolveVectors(raw)
        : !early ? null
          : kind === 'number-line' ? resolveNumberLine(raw)
            : kind === 'ten-frame' ? resolveTenFrame(raw)
              : kind === 'hundred-chart' ? resolveHundredChart(raw)
                : kind === 'fact-triangle' ? resolveFactTriangle(raw, early)
                  : null;
    if (!out) return null;
    return JSON.stringify(out).length <= L.maxBytes ? out : null;
  } catch {
    return null;
  }
}

/**
 * Does a drawn function agree with the function an exam question's `check`
 * was written for? A different function means the picture and the checked key
 * are about two things, so the caller drops the picture. When the check is an
 * equation, absent, or compares too few points, this cannot tell and says yes —
 * it is a narrow guard, not a proof the drawing is right.
 */
export function figureConsistentWith(figure: Figure, checkQuestion: string | null | undefined): boolean {
  if (figure.kind !== 'function-graph' || typeof checkQuestion !== 'string' || !checkQuestion) return true;
  const checked = compileExpression(checkQuestion.trim());
  if (!checked) return true;
  const [x0, x1] = figure.x;
  const xs = Array.from({ length: 24 }, (_, i) => x0 + ((x1 - x0) * i) / 23);
  let compared = 0;
  for (const { expr } of figure.functions) {
    const drawn = compileExpression(expr);
    if (!drawn) continue;
    let same = true;
    let n = 0;
    for (const x of xs) {
      const a = drawn(x);
      const b = checked(x);
      if (a === null || b === null || !Number.isFinite(a) || !Number.isFinite(b)) continue;
      n++;
      if (Math.abs(a - b) > 1e-6 * Math.max(1, Math.abs(a), Math.abs(b))) same = false;
    }
    // No early exit: `n` must count every comparable sample before we decide
    // whether there were enough of them to judge at all.
    if (n < 8) continue;
    compared++;
    if (same) return true;
  }
  return compared === 0;
}
