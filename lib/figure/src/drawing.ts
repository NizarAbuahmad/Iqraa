/**
 * Figures that are not on the coordinate plane are laid out as generic drawing primitives (lines, arcs
 * as SVG path strings, text, dots). Pure: a figure and a box in, primitives out, so the app
 * (react-native-svg, `DrawingView`) and the exports (`drawingSvg`) draw the same picture. A new kind
 * (shape, number line, counters, chart) writes only its own `layout*` and reuses both renderers.
 */
import { distToLines, type Box, type Pt } from './geometry.ts';
import { arcSpan } from './angles.ts';
import type { AngleArc, AnglesFigure } from './types.ts';

export type Tone = 'ink' | 'accent' | 'muted' | 'mark';
export type Prim =
  | { t: 'line'; a: Pt; b: Pt; tone: Tone; dash?: boolean }
  | { t: 'path'; d: string; tone: Tone; fill?: Tone }
  | { t: 'text'; at: Pt; s: string; tone: Tone; anchor?: 'start' | 'middle' | 'end'; size?: number; bold?: boolean }
  | { t: 'dot'; at: Pt; r: number; tone: Tone };
export type Drawing = { w: number; h: number; prims: Prim[] };

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
/**
 * A value printed in a drawing. In Arabic: `x` → «س», digits Arabic-Indic, and the whole run wrapped in a
 * left-to-right isolate, because «٥٠°» next to an operator otherwise scrambles (see CLAUDE.md,
 * *Arabic-Indic digits next to operators*). This is the only place that decides it. If the isolate
 * characters show as boxes on a device, change them here and nowhere else.
 */
export function mathText(s: string, lang: 'ar' | 'en'): string {
  if (lang !== 'ar') return s;
  const t = s.replace(/(?<![A-Za-z])x(?![A-Za-z])/g, 'س').replace(/[0-9]/g, d => ARABIC_DIGITS[Number(d)]!);
  // A run holding «س» (or any Arabic letter, such as the unit in «٥ م») is Arabic text: an RTL isolate mirrors its
  // parentheses and puts «°» at the left end, so «(٣س+٥)°» reads right to left as written. A digits-only run keeps
  // the LTR isolate. Arabic-Indic digits (U+0660-0669) are outside ء-ي, so they never trip this.
  return /[ء-ي]/.test(t) ? `\u2067${t}\u2069` : `\u2066${t}\u2069`;
}

/**
 * A range of two whole numbers, «a–b» (a histogram's class label). In English it is the plain text. In Arabic it is NOT `mathText`:
 * Arabic-Indic digits are bidi type AN, so «٣٠–٣٩» inside a left-to-right ISOLATE (what `mathText` writes) is laid out as «٣٩–٣٠», the
 * upper bound first (the operator between two AN runs takes the right-to-left direction; CLAUDE.md, *Arabic-Indic digits next to
 * operators*). A left-to-right OVERRIDE (U+202D … U+202C) puts every character in order, and is safe here because the run holds only
 * digits and the dash, never an Arabic letter (an override would reverse letters). One text, no second prim. `lo == hi` is one number.
 */
export function rangeText(lo: number, hi: number, lang: 'ar' | 'en'): string {
  const one = (v: number) => (lang === 'ar' ? String(v).replace(/[0-9]/g, d => ARABIC_DIGITS[Number(d)]!) : String(v));
  if (lo === hi) return mathText(String(lo), lang);
  return lang === 'ar' ? `\u202D${one(lo)}\u2013${one(hi)}\u202C` : `${lo}\u2013${hi}`;
}

const rad = (d: number) => (d * Math.PI) / 180;
const f1 = (v: number) => Math.round(v * 10) / 10;
const widthOf = (s: string) => Math.max(10, s.replace(/[\u2066\u2067\u2069]/g, '').length * 8 + 4);

type Placed = { c: Pt; w: number };

type Space = { avoid: Pt[][]; box: Box; placed: Placed[] };

/**
 * The first candidate centre whose whole text box (not just its middle) is inside the box, clear of every
 * ray and arc, and not on top of a letter already placed; failing that the roomiest one
 * inside; never outside the box. A wide label in a narrow wedge therefore moves out past the rays' ends
 * rather than sitting on them.
 */
function placeText(cands: Pt[], w: number, sp: Space): Pt {
  let best: Pt | null = null;
  let bestScore = -Infinity;
  const steps = Math.max(1, Math.ceil(w / 8));
  const xs = Array.from({ length: steps + 1 }, (_, i) => -w / 2 + (w * i) / steps);
  for (const c of cands) {
    if (!(c.x - w / 2 >= 2 && c.x + w / 2 <= sp.box.w - 2 && c.y - 12 >= 2 && c.y + 4 <= sp.box.h - 2)) continue;
    let dr = Infinity;
    let dc = Infinity;
    for (const dx of xs) {
      for (const dy of [-10, -4, 1]) {
        const q = { x: c.x + dx, y: c.y + dy };
        const dRay = distToLines(q, sp.avoid);
        dr = Math.min(dr, dRay);
        if (dy === -4 && Math.abs(dx) < 1e-9) dc = dRay;
      }
    }
    if (dc === Infinity) dc = dr;
    const apart = sp.placed.every(o => Math.abs(o.c.x - c.x) >= (o.w + w) / 2 + 2 || Math.abs(o.c.y - c.y) >= 16);
    if (dr >= 5 && dc >= 9 && apart) return c;
    const score = (apart ? 0 : -100) + dr + dc / 2;
    if (score > bestScore) { best = c; bestScore = score; }
  }
  const first = cands[0] ?? { x: sp.box.w / 2, y: sp.box.h / 2 };
  return best ?? { x: Math.min(Math.max(first.x, w / 2 + 2), sp.box.w - w / 2 - 2), y: Math.min(Math.max(first.y, 14), sp.box.h - 6) };
}

/** What an arc prints: a given, an expression, or the unknown's letter — never a value for the unknown. */
function arcText(a: AngleArc, lang: 'ar' | 'en'): string | null {
  if (a.given !== undefined) return mathText(`${a.given}°`, lang);
  if (a.expr !== undefined) return mathText(`(${a.expr})°`, lang);
  if (a.unknown !== undefined) return a.unknown === '?' ? (lang === 'ar' ? '؟' : '?') : lang === 'ar' ? a.unknown.replace(/^x$/, 'س') : a.unknown;
  return null;
}

export function layoutAngles(fig: AnglesFigure, box: Box, lang: 'ar' | 'en'): Drawing {
  const cx = box.w / 2;
  const cy = box.h / 2;
  const R = Math.max(30, Math.min(box.w, box.h) / 2 - 24);
  const r = Math.max(22, R * 0.32);
  const at = (deg: number, rr: number): Pt => ({ x: cx + rr * Math.cos(rad(deg)), y: cy - rr * Math.sin(rad(deg)) });
  const o: Pt = { x: cx, y: cy };
  const degs = fig.rays.map(x => x.deg);
  const prims: Prim[] = [];
  const lines: Pt[][] = [];
  const placed: Placed[] = [];

  // A blank (one ray, no arc) marks its vertex so the student sees where to draw from.
  if (fig.arcs.length === 0) prims.push({ t: 'dot', at: { x: f1(o.x), y: f1(o.y) }, r: 3, tone: 'ink' });
  for (const ray of fig.rays) {
    const end = at(ray.deg, R);
    prims.push({ t: 'line', a: o, b: end, tone: 'ink' });
    lines.push([o, end]);
  }
  // What a letter must keep off: the rays, plus each arc (and the right-angle square) as a polyline.
  const avoid: Pt[][] = [...lines];
  for (const arc of fig.arcs) {
    const from = degs[arc.from]!;
    const span = arcSpan(degs, arc);
    if (arc.right) {
      const s = 14;
      const u = at(from, s);
      const v = at(from + span, s);
      avoid.push([u, { x: u.x + v.x - cx, y: u.y + v.y - cy }, v]);
    } else {
      avoid.push(Array.from({ length: 13 }, (_, i) => at(from + (span * i) / 12, r)));
    }
  }
  const sp: Space = { avoid, box, placed };
  for (const ray of fig.rays) {
    if (!ray.label) continue;
    const p = at(ray.deg, R + 13);
    prims.push({ t: 'text', at: { x: f1(p.x), y: f1(p.y + 5) }, s: ray.label, tone: 'ink', anchor: 'middle', bold: true });
    placed.push({ c: { x: p.x, y: p.y + 5 }, w: widthOf(ray.label) });
  }
  if (fig.vertex) {
    const w = widthOf(fig.vertex);
    const ring = [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]].map(([dx, dy]) => ({ x: cx + dx! * 16, y: cy + dy! * 16 + 4 }));
    const p = placeText(ring, w, sp);
    prims.push({ t: 'text', at: { x: f1(p.x), y: f1(p.y) }, s: fig.vertex, tone: 'ink', anchor: 'middle', bold: true });
    placed.push({ c: p, w });
  }

  for (const arc of fig.arcs) {
    const span = arcSpan(degs, arc);
    const from = degs[arc.from]!;
    const to = degs[arc.to]!;
    if (arc.right) {
      const s = 14;
      const u = { x: Math.cos(rad(from)), y: -Math.sin(rad(from)) };
      const v = { x: Math.cos(rad(to)), y: -Math.sin(rad(to)) };
      const p1 = { x: cx + s * u.x, y: cy + s * u.y };
      const p2 = { x: cx + s * (u.x + v.x), y: cy + s * (u.y + v.y) };
      const p3 = { x: cx + s * v.x, y: cy + s * v.y };
      prims.push({ t: 'path', d: `M ${f1(p1.x)} ${f1(p1.y)} L ${f1(p2.x)} ${f1(p2.y)} L ${f1(p3.x)} ${f1(p3.y)}`, tone: 'ink' });
      continue;
    }
    const a = at(from, r);
    const b = at(to, r);
    // Counter-clockwise on screen is sweep 0; an arc is never more than 180°, so large-arc is 0.
    prims.push({ t: 'path', d: `M ${f1(a.x)} ${f1(a.y)} A ${f1(r)} ${f1(r)} 0 0 0 ${f1(b.x)} ${f1(b.y)}`, tone: arc.unknown !== undefined ? 'accent' : 'ink' });
    const text = arcText(arc, lang);
    if (!text) continue;
    const mid = from + span / 2;
    const radii = span < 35 ? [r + 24, r + 38, R * 0.8, R + 24, R + 38] : [r + 18, r + 30, R * 0.78, R * 0.9, R + 24, R + 38];
    const w = widthOf(text);
    const p = placeText(radii.map(rr => at(mid, rr)), w, sp);
    prims.push({ t: 'text', at: { x: f1(p.x), y: f1(p.y + 4) }, s: text, tone: arc.unknown !== undefined ? 'accent' : 'ink', anchor: 'middle' });
    placed.push({ c: { x: p.x, y: p.y + 4 }, w });
  }
  return { w: box.w, h: box.h, prims };
}

const TONE: Record<Tone, string> = { ink: '#1f2937', accent: '#DC2626', muted: '#6b7280', mark: '#2563EB' };
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * A `Drawing` as one standalone SVG string, for the exports (no React). `ltr` writes `direction="ltr"` on the root: a
 * browser reads `text-anchor` start / end through the inherited direction, so inside an Arabic page (`dir="rtl"`) an
 * end-anchored label would hang to the right of its x. A layout that anchors a label to one side of a point (the chart's
 * scale numbers and stems) is drawn for left to right, so it says so.
 */
export function drawingSvg(d: Drawing, alt: string, ltr = false): string {
  const out: string[] = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg"${ltr ? ' direction="ltr"' : ''} viewBox="0 0 ${d.w} ${d.h}" width="${d.w}" height="${d.h}" role="img" aria-label="${esc(alt)}">`);
  out.push(`<rect width="${d.w}" height="${d.h}" fill="#ffffff"/>`);
  for (const p of d.prims) {
    if (p.t === 'line') {
      out.push(`<line x1="${f1(p.a.x)}" y1="${f1(p.a.y)}" x2="${f1(p.b.x)}" y2="${f1(p.b.y)}" stroke="${TONE[p.tone]}" stroke-width="2"${p.dash ? ' stroke-dasharray="4 3"' : ''}/>`);
    } else if (p.t === 'path') {
      out.push(`<path d="${esc(p.d)}" fill="${p.fill ? TONE[p.fill] : 'none'}"${p.fill ? ' fill-opacity="0.3"' : ''} stroke="${TONE[p.tone]}" stroke-width="1.8"/>`);
    } else if (p.t === 'dot') {
      out.push(`<circle cx="${f1(p.at.x)}" cy="${f1(p.at.y)}" r="${p.r}" fill="${TONE[p.tone]}"/>`);
    } else {
      out.push(`<text x="${f1(p.at.x)}" y="${f1(p.at.y)}" fill="${TONE[p.tone]}" font-size="${p.size ?? 14}" font-family="sans-serif" text-anchor="${p.anchor ?? 'start'}"${p.bold ? ' font-weight="700"' : ''}>${esc(p.s)}</text>`);
    }
  }
  out.push('</svg>');
  return out.join('');
}
