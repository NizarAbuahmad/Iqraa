/**
 * The `hundred-chart` figure as generic drawing primitives, so the app and the exports draw it with the renderers the
 * other kinds already use. Pure: a figure and a box in, primitives out.
 *
 * What is printed is decided here and nowhere else: every number of the window is a text EXCEPT a blank cell, whose number
 * appears in no primitive at all (the blank is the question). A blank cell is an outline in the accent tone; a shaded cell
 * is a double outline in the mark tone (a second inset border, so it still reads on a grey print), its number printed.
 *
 * The ANSWER side (`side === 'answer'`, the teacher's key only) writes each blank's number into its outline; nothing else changes.
 *
 * Numbers increase from left to right in Arabic too (nothing is mirrored); only the digits are Arabic-Indic (`mathText`).
 */
import { mathText, type Drawing, type Prim } from './drawing.ts';
import type { Box } from './geometry.ts';
import type { FigureSide } from './answerView.ts';
import type { HundredChartFigure } from './types.ts';

const f1 = (v: number) => Math.round(v * 10) / 10;
const MARGIN = 6;
const INSET = 3;
/** A count read from a figure that may have skipped the gate: a whole number in lo..hi, never a loop bound the caller controls. */
const clampInt = (v: unknown, lo: number, hi: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.floor(v))) : lo);
const list = (v: unknown): number[] => (Array.isArray(v) ? v.filter((x): x is number => typeof x === 'number' && Number.isFinite(x)) : []);

const rect = (x0: number, y0: number, x1: number, y1: number): string =>
  `M ${f1(x0)} ${f1(y0)} L ${f1(x1)} ${f1(y0)} L ${f1(x1)} ${f1(y1)} L ${f1(x0)} ${f1(y1)} L ${f1(x0)} ${f1(y0)}`;

export function layoutHundredChart(f: HundredChartFigure, box: Box, lang: 'ar' | 'en', side: FigureSide = 'question'): Drawing {
  const startRow = clampInt(f.startRow, 0, 9);
  const rows = clampInt(f.rows, 1, 10 - startRow);
  const hidden = new Set(list(f.hidden));
  const shaded = new Set(list(f.shaded));
  const cw = Math.max(0, (box.w - 2 * MARGIN) / 10);
  const ch = Math.max(0, Math.min(cw * 0.8, (box.h - 2 * MARGIN) / rows));
  const x0 = (box.w - 10 * cw) / 2;
  const y0 = (box.h - rows * ch) / 2;
  const size = Math.max(8, Math.min(14, ch * 0.5));
  const prims: Prim[] = [];
  const marks: Prim[] = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < 10; c++) {
      const n = (startRow + r) * 10 + c + 1;
      const x = x0 + c * cw;
      const y = y0 + r * ch;
      if (hidden.has(n)) {
        // The blank: an outline and nothing inside it.
        marks.push({ t: 'path', d: rect(x + 1, y + 1, x + cw - 1, y + ch - 1), tone: 'accent' });
        prims.push({ t: 'path', d: rect(x, y, x + cw, y + ch), tone: 'muted' });
        // The key's copy: the same outline with its number written in, in the accent tone so the teacher sees which cells were the question.
        if (side === 'answer') marks.push({ t: 'text', at: { x: f1(x + cw / 2), y: f1(y + ch / 2 + size * 0.35) }, s: mathText(String(n), lang), tone: 'accent', anchor: 'middle', size: f1(size), bold: true });
        continue;
      }
      prims.push({ t: 'path', d: rect(x, y, x + cw, y + ch), tone: 'muted' });
      if (shaded.has(n)) {
        const i = Math.min(INSET, cw / 4, ch / 4);
        marks.push({ t: 'path', d: rect(x + i, y + i, x + cw - i, y + ch - i), tone: 'mark' });
        marks.push({ t: 'path', d: rect(x + 1, y + 1, x + cw - 1, y + ch - 1), tone: 'mark' });
      }
      prims.push({ t: 'text', at: { x: f1(x + cw / 2), y: f1(y + ch / 2 + size * 0.35) }, s: mathText(String(n), lang), tone: 'ink', anchor: 'middle', size: f1(size) });
    }
  }
  return { w: box.w, h: box.h, prims: [...prims, ...marks] };
}
