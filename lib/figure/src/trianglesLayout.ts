/**
 * Layout of the `triangles` figure as generic drawing primitives (the same renderers as every other drawing).
 * Each triangle is drawn to scale from the angles `solveTriangle` decides, its longest side flat along the
 * bottom. Vertex letters sit outside the corner, arcs and the right-angle square inside it, a printed measure
 * beside its arc and an unknown as its letter in the accent tone, never as a number.
 */
import { mathText, type Drawing, type Prim } from './drawing.ts';
import type { Box, Pt } from './geometry.ts';
import { solveTriangle } from './triangles.ts';
import type { TriangleSpec, TrianglesFigure } from './types.ts';

const MARGIN = 30;
const rad = (d: number) => (d * Math.PI) / 180;
const f1 = (v: number) => Math.round(v * 10) / 10;
const sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, y: a.y - b.y });
const len = (a: Pt) => Math.hypot(a.x, a.y);
const unit = (a: Pt): Pt => { const l = len(a) || 1; return { x: a.x / l, y: a.y / l }; };
const widthOf = (s: string) => Math.max(10, s.replace(/[\u2066\u2067\u2069]/g, '').length * 8 + 4);

/** Corner coordinates (y down) for angles at a, b, c: the longest side along the bottom, the opposite corner above it. */
function corners(deg: [number, number, number]): [Pt, Pt, Pt] {
  const sides = deg.map(d => Math.sin(rad(d)));
  // Side i is opposite corner i; the base is the longest, so its opposite corner is the apex.
  const apex = sides.indexOf(Math.max(...sides));
  const [p, q] = [0, 1, 2].filter(i => i !== apex) as [number, number];
  const base = sides[apex]!;
  // From p, the apex is at distance (side opposite q) along the direction `deg[p]` above the base.
  const dist = sides[q]!;
  const pts: Pt[] = [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }];
  pts[p] = { x: 0, y: 0 };
  pts[q] = { x: base, y: 0 };
  pts[apex] = { x: dist * Math.cos(rad(deg[p]!)), y: -dist * Math.sin(rad(deg[p]!)) };
  return pts as [Pt, Pt, Pt];
}

function arcPath(v: Pt, u: Pt, w: Pt, r: number): string {
  const a = { x: v.x + u.x * r, y: v.y + u.y * r };
  const b = { x: v.x + w.x * r, y: v.y + w.y * r };
  // Screen y points down: the sweep that stays inside the corner is the one whose cross product agrees.
  const cross = u.x * w.y - u.y * w.x;
  return `M ${f1(a.x)} ${f1(a.y)} A ${f1(r)} ${f1(r)} 0 0 ${cross > 0 ? 1 : 0} ${f1(b.x)} ${f1(b.y)}`;
}

const CORNERS = ['a', 'b', 'c'] as const;
const SIDES = ['ab', 'bc', 'ca'] as const;

function drawTriangle(t: TriangleSpec, cell: Box, ox: number, fig: TrianglesFigure, lang: 'ar' | 'en', prims: Prim[]): void {
  const solved = solveTriangle(t);
  if (!solved) return;
  const raw = corners(solved.deg);
  const xs = raw.map(p => p.x);
  const ys = raw.map(p => p.y);
  const w = Math.max(...xs) - Math.min(...xs);
  const h = Math.max(...ys) - Math.min(...ys);
  const scale = Math.min((cell.w - 2 * MARGIN) / w, (cell.h - 2 * MARGIN) / h);
  const left = ox + (cell.w - w * scale) / 2 - Math.min(...xs) * scale;
  const top = (cell.h - h * scale) / 2 - Math.min(...ys) * scale;
  const P = raw.map(p => ({ x: left + p.x * scale, y: top + p.y * scale })) as [Pt, Pt, Pt];
  const centroid: Pt = { x: (P[0].x + P[1].x + P[2].x) / 3, y: (P[0].y + P[1].y + P[2].y) / 3 };

  for (let i = 0; i < 3; i++) prims.push({ t: 'line', a: P[i]!, b: P[(i + 1) % 3]!, tone: 'ink' });

  // Equal-side ticks and printed lengths, at each side's midpoint.
  for (let i = 0; i < 3; i++) {
    const mark = t.sides?.[SIDES[i]!];
    if (!mark) continue;
    const a = P[i]!;
    const b = P[(i + 1) % 3]!;
    const mid: Pt = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const along = unit(sub(b, a));
    const perp = { x: -along.y, y: along.x };
    for (let k = 0; k < (mark.ticks ?? 0); k++) {
      const c: Pt = { x: mid.x + along.x * (k - ((mark.ticks ?? 1) - 1) / 2) * 5, y: mid.y + along.y * (k - ((mark.ticks ?? 1) - 1) / 2) * 5 };
      prims.push({ t: 'line', a: { x: f1(c.x - perp.x * 5), y: f1(c.y - perp.y * 5) }, b: { x: f1(c.x + perp.x * 5), y: f1(c.y + perp.y * 5) }, tone: 'ink' });
    }
    if (mark.given !== undefined) {
      const outward = (mid.x - centroid.x) * perp.x + (mid.y - centroid.y) * perp.y >= 0 ? 1 : -1;
      const s = mathText(`${mark.given} ${lang === 'ar' ? (fig.unit === 'm' ? 'م' : 'سم') : (fig.unit ?? 'cm')}`, lang);
      const wd = widthOf(s);
      const at = { x: mid.x + perp.x * outward * (12 + (Math.abs(perp.x) * wd) / 2), y: mid.y + perp.y * outward * 12 + 4 };
      prims.push({ t: 'text', at: { x: f1(at.x), y: f1(at.y) }, s, tone: 'ink', anchor: 'middle' });
    }
  }

  // Corners: arcs, the right-angle square, a printed measure or the unknown's letter, and the vertex letter.
  for (let i = 0; i < 3; i++) {
    const v = P[i]!;
    const u = unit(sub(P[(i + 1) % 3]!, v));
    const w2 = unit(sub(P[(i + 2) % 3]!, v));
    const shortest = Math.min(len(sub(P[(i + 1) % 3]!, v)), len(sub(P[(i + 2) % 3]!, v)));
    const r = Math.max(10, Math.min(20, shortest * 0.25));
    const bis = unit({ x: u.x + w2.x, y: u.y + w2.y });
    const m = t.angles?.[CORNERS[i]!];
    const half = rad(solved.deg[i]! / 2);

    if (m?.right) {
      const s = Math.min(14, shortest * 0.3);
      const p1 = { x: v.x + u.x * s, y: v.y + u.y * s };
      const p2 = { x: v.x + (u.x + w2.x) * s, y: v.y + (u.y + w2.y) * s };
      const p3 = { x: v.x + w2.x * s, y: v.y + w2.y * s };
      prims.push({ t: 'path', d: `M ${f1(p1.x)} ${f1(p1.y)} L ${f1(p2.x)} ${f1(p2.y)} L ${f1(p3.x)} ${f1(p3.y)}`, tone: 'ink' });
    }
    const arcs = m?.arcs ?? (m && !m.right && (m.given !== undefined || m.unknown !== undefined) ? 1 : 0);
    const tone = m?.unknown !== undefined ? 'accent' : 'ink';
    if (!m?.right) {
      for (let k = 0; k < arcs; k++) prims.push({ t: 'path', d: arcPath(v, u, w2, r + k * 4), tone });
    }

    const text = m?.given !== undefined ? mathText(`${m.given}°`, lang)
      : m?.unknown !== undefined ? (m.unknown === '?' ? (lang === 'ar' ? '؟' : '?') : lang === 'ar' ? m.unknown.replace(/^x$/, 'س') : m.unknown)
        : null;
    // The vertex letter sits outside the corner, straight away from the opposite side.
    const out = { x: -bis.x, y: -bis.y };
    const letter = t.vertices[i]!;
    const lAt = { x: v.x + out.x * 14, y: v.y + out.y * 14 + 5 };
    prims.push({ t: 'text', at: { x: f1(lAt.x), y: f1(lAt.y) }, s: letter, tone: 'ink', anchor: 'middle', bold: true });

    if (text) {
      const wd = widthOf(text);
      // Inside the corner when the text fits before the sides close in on it; otherwise beyond the vertex letter.
      const need = (wd / 2 + 4) / Math.max(0.2, Math.sin(half));
      const inside = need + r <= shortest * 0.7;
      const d = inside ? Math.max(r + 10, need) : 30;
      const dir = inside ? bis : out;
      prims.push({ t: 'text', at: { x: f1(v.x + dir.x * d), y: f1(v.y + dir.y * d + 4) }, s: text, tone, anchor: 'middle' });
    }
  }
}

export function layoutTriangles(fig: TrianglesFigure, box: Box, lang: 'ar' | 'en'): Drawing {
  const prims: Prim[] = [];
  const n = fig.triangles.length;
  const cell: Box = { w: box.w / n, h: box.h };
  fig.triangles.forEach((t, i) => drawTriangle(t, cell, i * cell.w, fig, lang, prims));
  return { w: box.w, h: box.h, prims };
}
