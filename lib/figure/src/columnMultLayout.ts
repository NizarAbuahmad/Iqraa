/**
 * The `column-mult` figure as generic drawing primitives, so the app and the exports draw it with the renderers the other
 * kinds already use. Pure: a figure and a box in, primitives out.
 *
 * Every digit is its own text on a grid of columns, right-aligned, so the places line up the way they do on the book's page.
 * Left to right in Arabic too (nothing is mirrored; digits are 0-9, as the books print them). What is printed is decided
 * here: unsolved, the multiplicand, the multiplier with its «×» and the rule; solved, also the carries (accent, small, over the
 * digit that receives them: one-digit multipliers only, as in the book's own panels), the partial products with «+» before the
 * shifted one, and the product under its own rule.
 */
import type { Drawing, Prim } from './drawing.ts';
import type { Box } from './geometry.ts';
import { columnMultPartials } from './columnMult.ts';
import type { ColumnMultFigure } from './types.ts';

const f1 = (v: number) => Math.round(v * 10) / 10;
const MARGIN = 8;
const clampInt = (v: unknown, lo: number, hi: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.floor(v))) : lo);
const digitsOf = (n: number): string[] => String(n).split('');

type Row = { cells: string[]; sign?: string; weight: number; ruleBelow?: boolean; carries?: (string | null)[] };

export function layoutColumnMult(f: ColumnMultFigure, box: Box, _lang: 'ar' | 'en'): Drawing {
  const a = clampInt(f.a, 10, 9999);
  const b = clampInt(f.b, 2, 99);
  const solved = f.solved === true;
  const partials = columnMultPartials({ kind: 'column-mult', a, b });
  const product = a * b;

  const rows: Row[] = [];
  if (solved && b < 10) {
    // One partial product: the carries of a x b, each over the digit that receives it (the book's red 2 5 2 over 1263 x 8).
    const ds = digitsOf(a).map(Number).reverse();
    const carry: (string | null)[] = ds.map(() => null);
    let c = 0;
    for (let i = 0; i < ds.length; i++) {
      const t = ds[i]! * b + c;
      c = Math.floor(t / 10);
      if (i + 1 < ds.length) carry[i + 1] = c > 0 ? String(c) : null;
    }
    rows.push({ cells: [], weight: 0.7, carries: carry });
  }
  rows.push({ cells: digitsOf(a), weight: 1 });
  rows.push({ cells: digitsOf(b), sign: '\u00d7', weight: 1, ruleBelow: true });
  if (solved) {
    if (partials.length === 2) {
      rows.push({ cells: digitsOf(partials[0]!), weight: 1 });
      rows.push({ cells: digitsOf(partials[1]!), sign: '+', weight: 1, ruleBelow: true });
    }
    rows.push({ cells: digitsOf(product), weight: 1 });
  }

  // The widest number sets the columns; one more column on the left for the sign.
  const wide = Math.max(...rows.map(r => Math.max(r.cells.length, r.carries?.length ?? 0)));
  const cols = wide + 1;
  const cw = Math.max(8, Math.min(40, (box.w - 2 * MARGIN) / cols));
  const weight = rows.reduce((s, r) => s + r.weight, 0);
  const rh = Math.max(10, Math.min(40, (box.h - 2 * MARGIN) / weight));
  const size = f1(Math.max(8, Math.min(28, cw * 0.85, rh * 0.8)));
  const x0 = (box.w - cols * cw) / 2;
  let y = (box.h - weight * rh) / 2;
  const colX = (col: number) => x0 + (col + 0.5) * cw;

  const prims: Prim[] = [];
  for (const r of rows) {
    const mid = y + (r.weight * rh) / 2;
    const base = (sz: number) => f1(mid + 0.35 * sz);
    if (r.carries) {
      const sz = f1(size * 0.6);
      r.carries.forEach((c, i) => {
        if (c !== null) prims.push({ t: 'text', at: { x: f1(colX(cols - 1 - i)), y: base(sz) }, s: c, tone: 'accent', anchor: 'middle', size: sz, bold: true });
      });
    }
    r.cells.forEach((d, i) => {
      prims.push({ t: 'text', at: { x: f1(colX(cols - r.cells.length + i)), y: base(size) }, s: d, tone: 'ink', anchor: 'middle', size });
    });
    if (r.sign) prims.push({ t: 'text', at: { x: f1(colX(0)), y: base(size) }, s: r.sign, tone: 'ink', anchor: 'middle', size });
    y += r.weight * rh;
    if (r.ruleBelow) prims.push({ t: 'line', a: { x: f1(x0 + 0.1 * cw), y: f1(y) }, b: { x: f1(x0 + cols * cw - 0.1 * cw), y: f1(y) }, tone: 'ink' });
  }
  return { w: box.w, h: box.h, prims };
}
