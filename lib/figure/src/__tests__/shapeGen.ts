import type { ShapeFigure } from '../index.ts';

// One valid figure of each shape.
export const RECT = { kind: 'shape', shape: 'rectangle', unit: 'cm', w: { value: 8, show: 'given' }, h: { value: 5, show: 'given' } };
export const TRI = { kind: 'shape', shape: 'triangle', unit: 'cm', base: { value: 10, show: 'given' }, height: { value: 6, show: 'unknown', letter: 'x' } };
export const RT = { kind: 'shape', shape: 'right-triangle', unit: 'cm', a: { value: 6, show: 'given' }, b: { value: 8, show: 'given' }, c: { value: 10, show: 'unknown', letter: 'x' } };
export const CIRCLE = { kind: 'shape', shape: 'circle', unit: 'cm', measure: 'radius', len: { value: 7, show: 'given' } };

// A seeded generator, so a failure names its figure.
export function rng(seed: number) {
  let s = seed;
  const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
  const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)]!;
  return { rnd, int, pick };
}

const TRIPLES: [number, number, number][] = [[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25], [20, 21, 29], [9, 40, 41], [11, 60, 61]];

/** A random valid figure of one shape; `unknown` puts the one unknown on a random Len (never the circle's). */
export function randomShape(r: ReturnType<typeof rng>, shape: 'rectangle' | 'triangle' | 'right-triangle' | 'circle', unknown: boolean): ShapeFigure {
  const unit = r.pick(['cm', 'm'] as const);
  const ratioOk = (): [number, number] => {
    for (;;) {
      const x = r.int(1, 100);
      const y = r.int(1, 100);
      if (Math.max(x, y) / Math.min(x, y) <= 6) return [x, y];
    }
  };
  const lens = (vals: number[]) => {
    const u = unknown ? r.int(0, vals.length - 1) : -1;
    return vals.map((value, i) => (i === u ? { value, show: 'unknown' as const, letter: r.pick(['x', 'y', 'n', '?']) } : { value, show: r.pick(['given', 'given', 'none'] as const) }));
  };
  const fixGiven = (ls: ReturnType<typeof lens>) => {
    // At least one given.
    if (!ls.some(l => l.show === 'given')) { const i = ls.findIndex(l => l.show !== 'unknown'); ls[i] = { value: ls[i]!.value, show: 'given' }; }
    return ls;
  };
  if (shape === 'rectangle') {
    const [w, h] = ratioOk();
    const [lw, lh] = fixGiven(lens([w, h]));
    return { kind: 'shape', shape, unit, w: lw!, h: lh! };
  }
  if (shape === 'triangle') {
    const [b, h] = ratioOk();
    const [lb, lh] = fixGiven(lens([b, h]));
    return { kind: 'shape', shape, unit, base: lb!, height: lh!, ...(r.rnd() < 0.5 ? { foot: r.int(0, 100) } : {}) };
  }
  if (shape === 'right-triangle') {
    const [p, q, c0] = r.pick(TRIPLES);
    const k = r.int(1, Math.floor(100 / c0));
    const [a, b] = r.rnd() < 0.5 ? [p * k, q * k] : [q * k, p * k];
    const [la, lb, lc] = fixGiven(lens([a, b, c0 * k]));
    return { kind: 'shape', shape, unit, a: la!, b: lb!, c: lc! };
  }
  return { kind: 'shape', shape: 'circle', unit, measure: r.pick(['radius', 'diameter'] as const), len: { value: r.int(1, 100), show: 'given' } };
}

