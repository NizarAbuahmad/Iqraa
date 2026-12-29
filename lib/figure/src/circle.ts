/**
 * The `circle` figure: points on one circle, the lines between them and the angles they make (Grade 10 circle
 * geometry). Its gate, its measures and its layout.
 *
 * The drawing is to scale and the gate holds it to that: a printed measure must be the angle actually drawn, and sides
 * marked equal must be equal. A figure that fails is refused whole. The unknown's value is printed nowhere.
 */
import { mathText, placeText, textWidth, type Drawing, type Placed, type Prim } from './drawing.ts';
import type { Box, Pt } from './geometry.ts';
import { isLabel, isNum, isRec, type Rec } from './labels.ts';
import { numberIn } from './numberIn.ts';
import type { CircleAngle, CircleFigure, CircleLine } from './types.ts';

const UNKNOWN_LETTER = /^[A-Za-z]$/;
/** How far a printed measure may sit from the drawn one: points are on whole degrees, so halves round away. */
const MEASURE_TOL = 0.75;
/** Points closer than this on the circle would print their letters on top of each other. */
const MIN_APART = 8;
/** An outside point further than this many radii would shrink the circle to nothing. */
const MAX_OUTSIDE = 3.5;

const rad = (d: number) => (d * Math.PI) / 180;
const sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, y: a.y - b.y });
const add = (a: Pt, b: Pt, k = 1): Pt => ({ x: a.x + b.x * k, y: a.y + b.y * k });
const len = (a: Pt) => Math.hypot(a.x, a.y);
const unit = (a: Pt): Pt => {
  const l = len(a) || 1;
  return { x: a.x / l, y: a.y / l };
};

/** Unit circle, y upwards. */
const onCircle = (deg: number): Pt => ({ x: Math.cos(rad(deg)), y: Math.sin(rad(deg)) });
/** The tangent's direction at a point, counter-clockwise. */
const along = (p: Pt): Pt => ({ x: -p.y, y: p.x });

type Geo = Map<string, Pt>;

/** A line as a point and a direction: through two named points, or the tangent at one. */
function lineOf(line: CircleLine, geo: Geo): { p: Pt; d: Pt } | null {
  const a = geo.get(line[0]);
  if (!a) return null;
  if (line.length === 1) return { p: a, d: along(a) };
  const b = geo.get(line[1]!);
  return b && len(sub(b, a)) > 1e-9 ? { p: a, d: sub(b, a) } : null;
}

function meet(one: CircleLine, two: CircleLine, geo: Geo): Pt | null {
  const l = lineOf(one, geo);
  const m = lineOf(two, geo);
  if (!l || !m) return null;
  const den = l.d.x * m.d.y - l.d.y * m.d.x;
  if (Math.abs(den) < 1e-6) return null;
  const t = ((m.p.x - l.p.x) * m.d.y - (m.p.y - l.p.y) * m.d.x) / den;
  return add(l.p, l.d, t);
}

function positions(f: Pick<CircleFigure, 'center' | 'points' | 'outside'>): Geo | null {
  const geo: Geo = new Map();
  if (f.center) geo.set(f.center, { x: 0, y: 0 });
  for (const p of f.points) geo.set(p.label, onCircle(p.deg));
  for (const o of f.outside ?? []) {
    const at = meet(o.meet[0], o.meet[1], geo);
    if (!at || len(at) > MAX_OUTSIDE || len(at) < 1.05) return null;
    geo.set(o.label, at);
  }
  return geo;
}

/** Where ray `name` from `at` points: a named point, or `A+` / `A-`, along the tangent at A (counter-clockwise / clockwise). */
function ray(at: string, name: string, geo: Geo): Pt | null {
  const a = geo.get(at);
  if (!a) return null;
  if (name === `${at}+`) return along(a);
  if (name === `${at}-`) return { x: a.y, y: -a.x };
  const b = geo.get(name);
  return b && len(sub(b, a)) > 1e-9 ? unit(sub(b, a)) : null;
}

function between(at: string, from: string, to: string, geo: Geo): number | null {
  const u = ray(at, from, geo);
  const v = ray(at, to, geo);
  if (!u || !v) return null;
  const c = (u.x * v.x + u.y * v.y) / (len(u) * len(v));
  return (Math.acos(Math.max(-1, Math.min(1, c))) * 180) / Math.PI;
}

/** The angle the drawing really makes at `at` between the two rays, in degrees, or null. */
export function circleAngle(figure: CircleFigure, at: string, from: string, to: string): number | null {
  const geo = positions(figure);
  return geo ? between(at, from, to, geo) : null;
}

const only = (r: Rec, keys: string[]) => Object.keys(r).every(k => keys.includes(k));
const list = (v: unknown, min: number, max: number): unknown[] | null =>
  Array.isArray(v) && v.length >= min && v.length <= max ? v : null;

export function resolveCircle(raw: Rec): CircleFigure | null {
  if (!only(raw, ['kind', 'center', 'points', 'outside', 'segments', 'tangents', 'ticks', 'angles'])) return null;
  const center = raw['center'];
  if (center !== undefined && !isLabel(center)) return null;
  const names = new Set<string>(typeof center === 'string' ? [center] : []);
  const take = (label: unknown): label is string => {
    if (!isLabel(label) || names.has(label)) return false;
    names.add(label);
    return true;
  };

  const pl = list(raw['points'], 2, 6);
  if (!pl) return null;
  const points: CircleFigure['points'] = [];
  for (const p of pl) {
    if (!isRec(p) || !only(p, ['label', 'deg'])) return null;
    const deg = p['deg'];
    const label = p['label'];
    if (!isNum(deg) || !Number.isInteger(deg) || deg < 0 || deg > 359 || !take(label)) return null;
    if (points.some(q => Math.min(Math.abs(q.deg - deg), 360 - Math.abs(q.deg - deg)) < MIN_APART)) return null;
    points.push({ label, deg });
  }
  const onTheCircle = new Set(points.map(p => p.label));

  const line = (v: unknown): v is CircleLine =>
    Array.isArray(v) && v.length >= 1 && v.length <= 2 && v.every(n => typeof n === 'string' && names.has(n)) && (v.length === 2 || onTheCircle.has(v[0] as string));
  const pair = (v: unknown): v is [string, string] => line(v) && v.length === 2 && v[0] !== v[1];

  const outside: NonNullable<CircleFigure['outside']> = [];
  if (raw['outside'] !== undefined) {
    const ol = list(raw['outside'], 1, 2);
    if (!ol) return null;
    for (const o of ol) {
      if (!isRec(o) || !only(o, ['label', 'meet'])) return null;
      const m = list(o['meet'], 2, 2);
      const label = o['label'];
      if (!m || !m.every(line) || !take(label)) return null;
      outside.push({ label, meet: [m[0] as CircleLine, m[1] as CircleLine] });
    }
  }

  const geo = positions({ ...(typeof center === 'string' ? { center } : {}), points, outside });
  if (!geo) return null;

  const segments = list(raw['segments'], 1, 12);
  if (!segments || !segments.every(pair)) return null;

  const tl = raw['tangents'] === undefined ? [] : list(raw['tangents'], 1, 2);
  if (!tl || !tl.every(t => typeof t === 'string' && onTheCircle.has(t))) return null;

  const tk = raw['ticks'] === undefined ? [] : list(raw['ticks'], 2, 4);
  if (!tk || !tk.every(pair)) return null;
  const lengths = (tk as [string, string][]).map(([a, b]) => len(sub(geo.get(a)!, geo.get(b)!)));
  if (lengths.some(l => Math.abs(l - lengths[0]!) > 0.01 * lengths[0]!)) return null;

  const al = list(raw['angles'], 1, 8);
  if (!al) return null;
  const angles: CircleAngle[] = [];
  const unknowns = new Set<string>();
  for (const a of al) {
    if (!isRec(a) || !only(a, ['at', 'from', 'to', 'given', 'unknown'])) return null;
    const { at, from, to, given, unknown } = a;
    if (typeof at !== 'string' || typeof from !== 'string' || typeof to !== 'string') return null;
    const span = between(at, from, to, geo);
    if (span === null || span < 1 || span > 179) return null;
    if (given !== undefined) {
      if (unknown !== undefined || !isNum(given) || !Number.isInteger(given) || Math.abs(given - span) > MEASURE_TOL) return null;
      angles.push({ at, from, to, given });
    } else {
      if (unknown !== '?' && (typeof unknown !== 'string' || !UNKNOWN_LETTER.test(unknown) || names.has(unknown) || unknowns.has(unknown))) return null;
      if (unknown !== '?') unknowns.add(unknown as string);
      angles.push({ at, from, to, unknown: unknown as string });
    }
  }

  return {
    kind: 'circle',
    ...(typeof center === 'string' ? { center } : {}),
    points,
    ...(outside.length > 0 ? { outside } : {}),
    segments: segments as [string, string][],
    ...(tl.length > 0 ? { tangents: tl as string[] } : {}),
    ...(tk.length > 0 ? { ticks: tk as [string, string][] } : {}),
    angles,
  };
}

/** A bare-number key must be a measure of one of the figure's marked angles (`figureAnswerAgrees`). */
export function circleAnswerAgrees(figure: CircleFigure, answer: string): boolean {
  const n = numberIn(answer);
  if (n === null) return true;
  return figure.angles.some(a => Math.abs((circleAngle(figure, a.at, a.from, a.to) ?? NaN) - n) <= MEASURE_TOL);
}

/** A key the figure prints, that no unknown angle also measures, is the answer on the page. */
export function circleLeaksAnswer(figure: CircleFigure, answer: string): boolean {
  const n = numberIn(answer);
  if (n === null || !figure.angles.some(a => a.given === n)) return false;
  return !figure.angles.some(a => a.unknown !== undefined && Math.abs((circleAngle(figure, a.at, a.from, a.to) ?? NaN) - n) <= MEASURE_TOL);
}

const PAD = 22;
/** A tangent drawn past its point of contact, in radii. */
const STUB = 0.8;

export function layoutCircle(fig: CircleFigure, box: Box, lang: 'ar' | 'en'): Drawing {
  const geo = positions(fig)!;
  const stubs = (fig.tangents ?? []).map(t => {
    const p = geo.get(t)!;
    return [add(p, along(p), -STUB), add(p, along(p), STUB)] as const;
  });

  // Fit the circle, the outside points and the tangent stubs into the box, with room for the letters.
  const xs = [-1, 1, ...[...geo.values()].map(p => p.x), ...stubs.flat().map(p => p.x)];
  const ys = [-1, 1, ...[...geo.values()].map(p => p.y), ...stubs.flat().map(p => p.y)];
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const r = Math.min((box.w - 2 * PAD) / (x1 - x0), (box.h - 2 * PAD) / (y1 - y0));
  const px = (p: Pt): Pt => ({
    x: Math.round((box.w / 2 + (p.x - (x0 + x1) / 2) * r) * 10) / 10,
    y: Math.round((box.h / 2 - (p.y - (y0 + y1) / 2) * r) * 10) / 10,
  });
  const at = new Map([...geo].map(([k, p]) => [k, px(p)]));
  const o = px({ x: 0, y: 0 });

  const prims: Prim[] = [{
    t: 'path',
    d: `M ${o.x + r} ${o.y} A ${r} ${r} 0 1 1 ${o.x - r} ${o.y} A ${r} ${r} 0 1 1 ${o.x + r} ${o.y} Z`,
    tone: 'ink',
  }];
  const lines: Pt[][] = [];
  for (const [a, b] of fig.segments) {
    prims.push({ t: 'line', a: at.get(a)!, b: at.get(b)!, tone: 'ink' });
    lines.push([at.get(a)!, at.get(b)!]);
  }
  for (const [a, b] of stubs) {
    prims.push({ t: 'line', a: px(a), b: px(b), tone: 'ink' });
    lines.push([px(a), px(b)]);
  }
  for (const [a, b] of fig.ticks ?? []) {
    const [p, q] = [at.get(a)!, at.get(b)!];
    const d = unit(sub(q, p));
    // Off the middle, where the centre's dot and letter sit on a diameter.
    const c = add(p, sub(q, p), 0.55);
    prims.push({ t: 'line', a: add(c, { x: -d.y, y: d.x }, 5), b: add(c, { x: -d.y, y: d.x }, -5), tone: 'ink' });
  }

  const placed: Placed[] = [];
  const text = (s: string, candidates: Pt[], tone: 'ink' | 'accent', bold = false) => {
    const w = textWidth(s);
    const p = placeText(candidates, w, { avoid: lines, box, placed });
    prims.push({ t: 'text', at: { x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 }, s, tone, anchor: 'middle', ...(bold ? { bold } : {}) });
    placed.push({ c: p, w });
  };

  // Letters: a point on the circle is named just outside it, the centre beside its dot.
  for (const p of fig.points) {
    const q = at.get(p.label)!;
    const out = unit(sub(q, o));
    const turn = (k: number) => ({ x: out.x * Math.cos(k) - out.y * Math.sin(k), y: out.x * Math.sin(k) + out.y * Math.cos(k) });
    text(p.label, [0, 0.6, -0.6, 1.1, -1.1].map(k => add({ x: q.x, y: q.y + 5 }, turn(k), 13)), 'ink', true);
  }
  for (const p of fig.outside ?? []) {
    const q = at.get(p.label)!;
    const out = unit(sub(q, o));
    text(p.label, [13, 18].flatMap(k => [add({ x: q.x, y: q.y + 5 }, out, k), add({ x: q.x, y: q.y + 5 }, { x: -out.y, y: out.x }, k)]), 'ink', true);
  }
  if (fig.center) {
    prims.push({ t: 'dot', at: o, r: 3.5, tone: 'ink' });
    text(fig.center, [[0, 18], [0, -9], [13, 5], [-13, 5], [11, 17], [-11, 17]].map(([x, y]) => ({ x: o.x + x!, y: o.y + y! })), 'ink', true);
  }

  // Angle marks: an arc, and its measure or letter out along the bisector, as far as it needs to stay readable.
  const used = new Map<string, number>();
  for (const a of fig.angles) {
    const v = at.get(a.at)!;
    const dir = (name: string): Pt => {
      const d = ray(a.at, name, geo)!;
      return { x: d.x, y: -d.y };
    };
    const u = dir(a.from);
    const w = dir(a.to);
    const span = between(a.at, a.from, a.to, geo)!;
    const n = used.get(a.at) ?? 0;
    used.set(a.at, n + 1);
    // A narrow angle takes a wider arc, or it cannot be seen; neighbours at one vertex take different radii.
    const ar = Math.min((span < 25 ? 28 : 16) + (n % 2) * 6, r * 0.45);
    const p = add(v, u, ar);
    const q = add(v, w, ar);
    const sweep = u.x * w.y - u.y * w.x > 0 ? 1 : 0;
    const tone = a.unknown !== undefined ? 'accent' : 'ink';
    prims.push({ t: 'path', d: `M ${p.x.toFixed(1)} ${p.y.toFixed(1)} A ${ar.toFixed(1)} ${ar.toFixed(1)} 0 0 ${sweep} ${q.x.toFixed(1)} ${q.y.toFixed(1)}`, tone });
    const s = a.given !== undefined ? mathText(`${a.given}°`, lang)
      : a.unknown === '?' ? (lang === 'ar' ? '؟' : '?') : a.unknown!;
    const bis = unit(add(u, w));
    // Just past the arc, far enough along the bisector for the text to fit between the two sides. It never travels far
    // from its arc, nor past the shorter side's end: a measure out there reads as belonging to something else.
    const reach = (name: string) => {
      const end = at.get(name);
      return end ? len(sub(end, v)) : r;
    };
    const need = (textWidth(s) / 2 + 2) / Math.max(0.15, Math.sin(rad(span / 2)));
    const far = Math.max(ar + 9, Math.min(ar + 40, Math.min(reach(a.from), reach(a.to)) * 0.68));
    const first = Math.min(far, Math.max(ar + 9, need));
    const side = { x: -bis.y, y: bis.x };
    const candidates = [0, 6, 12, 18].map(k => Math.min(far, first + k)).flatMap(k =>
      [0, 4, -4].map(off => ({ x: v.x + bis.x * k + side.x * off, y: v.y + bis.y * k + side.y * off + 5 })),
    );
    text(s, candidates, tone);
  }

  return { w: box.w, h: box.h, prims };
}

/** A text alternative: what is drawn and what is printed, never what is asked. */
export function circleAlt(f: CircleFigure, lang: 'ar' | 'en'): string {
  const ar = lang === 'ar';
  const pts = f.points.map(p => p.label).join(ar ? '، ' : ', ');
  const marks = f.angles.map(a => {
    const name = `${a.from.replace(/[+-]$/, '')}${a.at}${a.to.replace(/[+-]$/, '')}`;
    const tangent = /[+-]$/.test(a.from) || /[+-]$/.test(a.to);
    const where = tangent ? (ar ? `الزاوية عند ${a.at} بين المماس والوتر` : `the angle at ${a.at} between tangent and chord`) : ar ? `الزاوية ${name}` : `angle ${name}`;
    return a.given !== undefined ? (ar ? `${where} قياسها ${a.given}°` : `${where} is ${a.given}°`) : ar ? `${where} مجهولة (${a.unknown})` : `${where} is unknown (${a.unknown})`;
  }).join(ar ? '؛ ' : '; ');
  const centre = f.center ? (ar ? ` مركزها ${f.center}` : ` with centre ${f.center}`) : '';
  return ar ? `رسم دائرة${centre} عليها النقاط ${pts}. ${marks}` : `Drawing of a circle${centre} through ${pts}. ${marks}`;
}
