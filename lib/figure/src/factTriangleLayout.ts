/**
 * The `fact-triangle` figure as generic drawing primitives, so the app and the exports draw it with the renderers the
 * other kinds already use. Pure: a figure and a box in, primitives out.
 *
 * What is printed is decided here and nowhere else: the two given corners are texts, the hidden corner is an accent
 * outline with NO text, and the operation's sign sits between the two bottom corners, above the base line (the line runs
 * through both boxes and would strike the sign out). The ANSWER side (`side === 'answer'`, the teacher's key only) writes the
 * hidden corner's number into its outline; nothing else changes. Numbers are never mirrored (the SVG is left to right in Arabic too);
 * only the digits are Arabic-Indic (`mathText`).
 */
import { mathText, type Drawing, type Prim } from './drawing.ts';
import type { Box } from './geometry.ts';
import type { FigureSide } from './answerView.ts';
import type { FactTriangleFigure } from './types.ts';

const f1 = (v: number) => Math.round(v * 10) / 10;
const MARGIN = 6;

const rect = (x0: number, y0: number, x1: number, y1: number): string =>
  `M ${f1(x0)} ${f1(y0)} L ${f1(x1)} ${f1(y0)} L ${f1(x1)} ${f1(y1)} L ${f1(x0)} ${f1(y1)} L ${f1(x0)} ${f1(y0)}`;

/** A corner value read from a figure that may have skipped the gate: a finite number, or 0. */
const val = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

export function layoutFactTriangle(f: FactTriangleFigure, box: Box, lang: 'ar' | 'en', side: FigureSide = 'question'): Drawing {
  const bw = Math.max(24, Math.min(64, box.w * 0.2));
  const bh = Math.max(20, Math.min(44, box.h * 0.26));
  const top = { x: box.w / 2, y: MARGIN + bh / 2 };
  const left = { x: MARGIN + bw / 2, y: box.h - MARGIN - bh / 2 };
  const right = { x: box.w - MARGIN - bw / 2, y: box.h - MARGIN - bh / 2 };
  const prims: Prim[] = [
    { t: 'path', d: `M ${f1(top.x)} ${f1(top.y)} L ${f1(left.x)} ${f1(left.y)} L ${f1(right.x)} ${f1(right.y)} L ${f1(top.x)} ${f1(top.y)}`, tone: 'muted' },
  ];
  const marks: Prim[] = [];
  const size = Math.max(14, Math.min(26, bh * 0.6));
  const corners = [['top', top], ['left', left], ['right', right]] as const;
  for (const [name, p] of corners) {
    const x0 = p.x - bw / 2;
    const y0 = p.y - bh / 2;
    if (f.hidden === name) {
      // The blank: an outline and nothing inside it.
      marks.push({ t: 'path', d: rect(x0, y0, x0 + bw, y0 + bh), tone: 'accent' });
      // The key's copy: the corner's number written into its outline, in the accent tone.
      if (side === 'answer') marks.push({ t: 'text', at: { x: f1(p.x), y: f1(p.y + size * 0.35) }, s: mathText(String(val(f[name])), lang), tone: 'accent', anchor: 'middle', size: f1(size), bold: true });
      continue;
    }
    prims.push({ t: 'path', d: rect(x0, y0, x0 + bw, y0 + bh), tone: 'ink' });
    prims.push({ t: 'text', at: { x: f1(p.x), y: f1(p.y + size * 0.35) }, s: mathText(String(val(f[name])), lang), tone: 'ink', anchor: 'middle', size: f1(size) });
  }
  prims.push({ t: 'text', at: { x: f1(box.w / 2), y: f1(left.y - bh / 2 - 4) }, s: f.op === 'mul' ? '×' : '+', tone: 'muted', anchor: 'middle', size: f1(size * 1.1) });
  return { w: box.w, h: box.h, prims: [...prims, ...marks] };
}
