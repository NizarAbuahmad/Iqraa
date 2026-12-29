/**
 * The one gate every drawn figure passes: when the model writes it, when the API
 * hands it to a student, when a card is built. It never repairs — a figure
 * outside the limits is refused whole and the caller shows words, as
 * `resolveSlideLayout` does for slide diagrams.
 *
 * A label can never hold a value (1–3 letters, optionally one digit and a
 * prime), which is what stops a drawing giving a question's answer away.
 */
import { resolvePicture } from './pictures.ts';
import { compileExpression } from './expression.ts';
import { resolveAngles } from './angles.ts';
import { resolveCircle } from './circle.ts';
import { resolveShape } from './shape.ts';
import { resolveTriangles } from './triangles.ts';
import { resolveNumberLine } from './numberLine.ts';
import { resolveCounters } from './counters.ts';
import { resolveChart } from './chart.ts';
import { resolveHundredChart } from './hundredChart.ts';
import { resolveColumnMult } from './columnMult.ts';
import { resolveFactTriangle } from './factTriangle.ts';
import { FIGURE_LIMITS } from './limits.ts';
import { isLabel, isNum, isRec, type Rec } from './labels.ts';
import type { Figure, FunctionGraph, VectorsFigure } from './types.ts';

export { FIGURE_LIMITS };

const L = FIGURE_LIMITS;
const isPair = (v: unknown): v is [number, number] => Array.isArray(v) && v.length === 2 && isNum(v[0]) && isNum(v[1]);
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

/** `allowBlank` admits the one-ray angles blank (see `isBlankAngles`); without it such a figure is refused, as ever. */
export function resolveFigure(raw: unknown, opts?: { allowBlank?: boolean }): Figure | null {
  try {
    if (!isRec(raw)) return null;
    const out = raw['kind'] === 'function-graph' ? resolveGraph(raw)
      : raw['kind'] === 'vectors' ? resolveVectors(raw)
        : raw['kind'] === 'angles' ? resolveAngles(raw, opts)
          : raw['kind'] === 'circle' ? resolveCircle(raw)
          : raw['kind'] === 'shape' ? resolveShape(raw)
            : raw['kind'] === 'triangles' ? resolveTriangles(raw)
            : raw['kind'] === 'number-line' ? resolveNumberLine(raw)
              : raw['kind'] === 'counters' ? resolveCounters(raw)
                : raw['kind'] === 'chart' ? resolveChart(raw)
                  : raw['kind'] === 'hundred-chart' ? resolveHundredChart(raw)
                    : raw['kind'] === 'fact-triangle' ? resolveFactTriangle(raw)
                      : raw['kind'] === 'column-mult' ? resolveColumnMult(raw)
                        : resolvePicture(raw);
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
