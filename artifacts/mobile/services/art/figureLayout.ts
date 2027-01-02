/**
 * Turns a figure into drawing primitives in a small coordinate box, so `ArtFigure.tsx` only has to paint them and this
 * file can be tested under bare `node --test`. Pure: no React Native import. A figure never carries a colour of its own
 * beyond its named one, and every primitive is outlined in INK so a pale colour is not lost against the paper.
 */
import { COLOURS, INK, PAPER, SHADOW, shadowLength, toneHex, type ColourName, type Figure, type HatchAngle, type Size, type StrokeStyle, type Token } from '@workspace/curriculum/art';

export type Prim = {
  /** SVG path data, absolute coordinates in the figure's box. */
  d: string;
  fill: string;
  stroke: string;
  strokeWidth: number;
  /** Dash pattern for a dotted stroke (round caps turn zero-length dashes into dots). */
  dash?: readonly [number, number];
  /** [x0, y0, x1, y1] of everything the primitive paints, stroke included. Tests keep it inside the box. */
  bbox: readonly [number, number, number, number];
};
export type Layout = { w: number; h: number; prims: Prim[] };

const f1 = (n: number): string => String(Math.round(n * 100) / 100);
const pts = (p: ReadonlyArray<readonly [number, number]>, close: boolean): string => p.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${f1(x)} ${f1(y)}`).join(' ') + (close ? ' Z' : '');
const boxOf = (p: ReadonlyArray<readonly [number, number]>, pad: number): Prim['bbox'] => {
  const xs = p.map(q => q[0]), ys = p.map(q => q[1]);
  return [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad];
};

const WEIGHT = { 1: 3, 2: 6, 3: 11 } as const;
const OUTLINE = 3;

function strokeLayout(style: StrokeStyle, weight: 1 | 2 | 3, vertical: boolean): Layout {
  const w = WEIGHT[weight];
  // Built lying down, then turned on its side for a vertical line.
  const t = (x: number, y: number): [number, number] => (vertical ? [y, x] : [x, y]);
  let d: string;
  let all: Array<[number, number]>;
  if (style === 'zigzag') {
    all = [t(10, 62), t(26, 38), t(42, 62), t(58, 38), t(74, 62), t(90, 38)];
    d = pts(all, false);
  } else if (style === 'curved') {
    const [a, b, c, e, g] = [t(10, 50), t(30, 14), t(50, 50), t(70, 86), t(90, 50)];
    all = [a, b, c, e, g];
    d = `M${f1(a[0])} ${f1(a[1])} Q${f1(b[0])} ${f1(b[1])} ${f1(c[0])} ${f1(c[1])} T${f1(g[0])} ${f1(g[1])}`;
  } else {
    all = [t(10, 50), t(90, 50)];
    d = pts(all, false);
  }
  const prim: Prim = { d, fill: 'none', stroke: INK, strokeWidth: w, bbox: boxOf(all, w / 2), ...(style === 'dotted' ? { dash: [0.1, w * 2.2] as const } : {}) };
  return { w: 100, h: 100, prims: [prim] };
}

const SIZE_UNIT: Record<Size, number> = { 1: 22, 2: 40, 3: 62 };

/** A token drawn centred on (cx, cy) with `unit` as its width. */
function tokenPrim(token: Token, cx: number, cy: number, unit: number): Prim {
  const fill = COLOURS[token.colour];
  const half = unit / 2;
  if (token.shape === 'circle') {
    const d = `M${f1(cx - half)} ${f1(cy)} a${f1(half)} ${f1(half)} 0 1 0 ${f1(unit)} 0 a${f1(half)} ${f1(half)} 0 1 0 ${f1(-unit)} 0 Z`;
    return { d, fill, stroke: INK, strokeWidth: OUTLINE, bbox: [cx - half - OUTLINE / 2, cy - half - OUTLINE / 2, cx + half + OUTLINE / 2, cy + half + OUTLINE / 2] };
  }
  const h = token.shape === 'rectangle' ? unit * 0.5 : token.shape === 'triangle' ? unit * 0.9 : unit;
  const p: Array<[number, number]> =
    token.shape === 'triangle'
      ? [[cx, cy - h / 2], [cx + half, cy + h / 2], [cx - half, cy + h / 2]]
      : [[cx - half, cy - h / 2], [cx + half, cy - h / 2], [cx + half, cy + h / 2], [cx - half, cy + h / 2]];
  return { d: pts(p, true), fill, stroke: INK, strokeWidth: OUTLINE, bbox: boxOf(p, OUTLINE / 2) };
}

type Seg = readonly [readonly [number, number], readonly [number, number]];

/** Pencil lines in one direction, clipped to the box, spaced `gap` apart (measured across the lines). */
function hatchSegments(angle: HatchAngle, gap: number, x0: number, y0: number, x1: number, y1: number): Seg[] {
  const out: Seg[] = [];
  if (angle === 0) {
    for (let y = y0 + gap / 2; y < y1; y += gap) out.push([[x0, y], [x1, y]]);
  } else if (angle === 90) {
    for (let x = x0 + gap / 2; x < x1; x += gap) out.push([[x, y0], [x, y1]]);
  } else if (angle === 45) {
    // "/" lines: x + y = c
    for (let c = x0 + y0 + gap; c < x1 + y1; c += gap * Math.SQRT2) {
      const a = Math.max(x0, c - y1), b = Math.min(x1, c - y0);
      if (b > a) out.push([[a, c - a], [b, c - b]]);
    }
  } else {
    // "\" lines: x - y = k
    for (let k = x0 - y1 + gap; k < x1 - y0; k += gap * Math.SQRT2) {
      const a = Math.max(x0, y0 + k), b = Math.min(x1, y1 + k);
      if (b > a) out.push([[a, a - k], [b, b - k]]);
    }
  }
  return out;
}

const HATCH_GAP: Record<1 | 2 | 3, number> = { 1: 6, 2: 10, 3: 16 };
const SHAPE_HEIGHT: Record<Token['shape'], number> = { circle: 1, square: 1, triangle: 0.9, rectangle: 0.5 };
const square = (x0: number, y0: number, x1: number, y1: number): Array<[number, number]> => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

export function layoutFigure(f: Figure): Layout {
  switch (f.kind) {
    case 'stroke':
      return strokeLayout(f.style, f.weight, f.orientation === 'vertical');
    case 'shape':
      return { w: 100, h: 100, prims: [tokenPrim(f.token, 50, 50, SIZE_UNIT[f.token.size] * 1.15)] };
    case 'poly': {
      const p = f.points.map(([x, y]) => [50 + x * 42, 50 + y * 42] as [number, number]);
      return { w: 100, h: 100, prims: [{ d: pts(p, true), fill: COLOURS[f.colour], stroke: INK, strokeWidth: OUTLINE, bbox: boxOf(p, OUTLINE / 2) }] };
    }
    case 'scene': {
      // Higher on the page is farther; the ground line is the bottom of the page.
      const unit = SIZE_UNIT[f.token.size] * 0.85;
      const cy = 14 + f.y * 56;
      const ground: Prim = { d: 'M6 94 L94 94', fill: 'none', stroke: INK, strokeWidth: 2, bbox: [5, 93, 95, 95] };
      return { w: 100, h: 100, prims: [ground, tokenPrim(f.token, 50, cy, unit)] };
    }
    case 'row': {
      const cell = 120 / f.tokens.length;
      const unit: Record<Size, number> = { 1: cell * 0.35, 2: cell * 0.58, 3: cell * 0.8 };
      return { w: 120, h: 24, prims: f.tokens.map((tk, i) => tokenPrim(tk, cell * (i + 0.5), 12, unit[tk.size])) };
    }
    case 'ramp': {
      const cell = 120 / f.tones.length;
      return {
        w: 120,
        h: 30,
        prims: f.tones.map((tone, i) => {
          const x0 = i * cell + 2, x1 = (i + 1) * cell - 2;
          const p: Array<[number, number]> = [[x0, 3], [x1, 3], [x1, 27], [x0, 27]];
          return { d: pts(p, true), fill: toneHex(f.colour, tone), stroke: INK, strokeWidth: 2, bbox: boxOf(p, 1) };
        }),
      };
    }
    case 'swatch': {
      const p: Array<[number, number]> = [[14, 14], [86, 14], [86, 86], [14, 86]];
      return { w: 100, h: 100, prims: [{ d: pts(p, true), fill: toneHex(f.colour, f.tone), stroke: INK, strokeWidth: OUTLINE, bbox: boxOf(p, OUTLINE / 2) }] };
    }
    case 'radial': {
      // Copies sit on a ring of radius 30; the motif is drawn a little smaller than a lone shape.
      const prims = f.copies.map((c) => {
        const a = (c.angle * Math.PI) / 180;
        return tokenPrim(c.token, 50 + 30 * Math.sin(a), 50 - 30 * Math.cos(a), SIZE_UNIT[c.token.size] * 0.45);
      });
      return { w: 100, h: 100, prims };
    }
    case 'road': {
      const horizon: Prim = { d: 'M6 38 L94 38', fill: 'none', stroke: INK, strokeWidth: 2, bbox: [5, 37, 95, 39] };
      const sides: Array<Array<[number, number]>> = f.converge
        ? [[[14, 94], [50, 38]], [[86, 94], [50, 38]]]
        : [[[34, 94], [34, 38]], [[66, 94], [66, 38]]];
      return { w: 100, h: 100, prims: [horizon, ...sides.map((p): Prim => ({ d: pts(p, false), fill: 'none', stroke: INK, strokeWidth: 5, bbox: boxOf(p, 2.5) }))] };
    }
    case 'persp': {
      // Points are in [-1, 1]; the drawing uses the middle 88 of a 100-unit box. The horizon is a dashed line, the meeting point is not drawn.
      const X = (v: number): number => 50 + 44 * v;
      const at = (p: readonly [number, number]): [number, number] => [X(p[0]), X(p[1])];
      const horizon: Prim = {
        d: `M${f1(X(-1))} ${f1(X(f.horizon))} L${f1(X(1))} ${f1(X(f.horizon))}`, fill: 'none', stroke: INK, strokeWidth: 2, dash: [6, 4],
        bbox: [X(-1) - 1, X(f.horizon) - 1, X(1) + 1, X(f.horizon) + 1],
      };
      const seg = (s: readonly [readonly [number, number], readonly [number, number]]): Prim => {
        const p = [at(s[0]), at(s[1])];
        return { d: pts(p, false), fill: 'none', stroke: INK, strokeWidth: 3, bbox: boxOf(p, 1.5) };
      };
      return { w: 100, h: 100, prims: [horizon, ...f.outline.map(seg), ...f.edges.map(seg)] };
    }
    case 'strip': {
      const cell = 120 / f.swatches.length;
      return {
        w: 120,
        h: 30,
        prims: f.swatches.map((s, i) => {
          const p = square(i * cell + 2, 3, (i + 1) * cell - 2, 27);
          return { d: pts(p, true), fill: toneHex(s.colour, s.tone), stroke: INK, strokeWidth: 2, bbox: boxOf(p, 1) };
        }),
      };
    }
    case 'shadow': {
      const dir = f.shadowSide === 'right' ? 1 : -1;
      const length = 14 * shadowLength(f.height);
      const ground: Prim = { d: 'M4 80 L96 80', fill: 'none', stroke: INK, strokeWidth: 2, bbox: [3, 79, 97, 81] };
      const cast = [[50, 80], [50 + dir * length, 80], [50 + dir * length, 90], [50, 90]] as Array<[number, number]>;
      const shadow: Prim = { d: pts(cast, true), fill: SHADOW, stroke: INK, strokeWidth: 2, bbox: boxOf(cast, 1) };
      const sun = tokenPrim({ shape: 'circle', size: 1, colour: 'yellow' }, f.light === 'left' ? 14 : 86, 56 - f.height * 14, 16);
      const object = tokenPrim(f.token, 50, 79 - (SHAPE_HEIGHT[f.token.shape] * 28) / 2, 28);
      return { w: 100, h: 100, prims: [ground, shadow, sun, object] };
    }
    case 'hatch': {
      const [x0, y0, x1, y1] = [14, 14, 86, 86];
      const gap = HATCH_GAP[f.spacing];
      const segs = f.directions.flatMap((a) => hatchSegments(a, gap, x0, y0, x1, y1));
      const frame: Prim = { d: pts(square(x0, y0, x1, y1), true), fill: PAPER, stroke: INK, strokeWidth: 3, bbox: [x0 - 1.5, y0 - 1.5, x1 + 1.5, y1 + 1.5] };
      const lines: Prim = { d: segs.map(([a, b]) => `M${f1(a[0])} ${f1(a[1])} L${f1(b[0])} ${f1(b[1])}`).join(' '), fill: 'none', stroke: INK, strokeWidth: 1.6, bbox: [x0 - 1, y0 - 1, x1 + 1, y1 + 1] };
      return { w: 100, h: 100, prims: [frame, lines] };
    }
    case 'space': {
      const frame = square(8, 8, 92, 92);
      const shape = f.points.map(([x, y]) => [50 + x * 36, 50 + y * 36] as [number, number]);
      const around = f.filled === 'around';
      return {
        w: 100,
        h: 100,
        prims: [
          { d: pts(frame, true), fill: around ? COLOURS[f.colour] : PAPER, stroke: INK, strokeWidth: OUTLINE, bbox: boxOf(frame, OUTLINE / 2) },
          { d: pts(shape, true), fill: around ? PAPER : COLOURS[f.colour], stroke: INK, strokeWidth: OUTLINE, bbox: boxOf(shape, OUTLINE / 2) },
        ],
      };
    }
    case 'pair': {
      const swatch = (x0: number, colour: ColourName): Prim => {
        const p = square(x0, 6, x0 + 52, 54);
        return { d: pts(p, true), fill: COLOURS[colour], stroke: INK, strokeWidth: OUTLINE, bbox: boxOf(p, OUTLINE / 2) };
      };
      return { w: 120, h: 60, prims: [swatch(4, f.a), swatch(64, f.b)] };
    }
    case 'rect': {
      const w = f.w * 8, h = f.h * 8;
      const p = square(50 - w / 2, 50 - h / 2, 50 + w / 2, 50 + h / 2);
      return { w: 100, h: 100, prims: [{ d: pts(p, true), fill: COLOURS.blue, stroke: INK, strokeWidth: OUTLINE, bbox: boxOf(p, OUTLINE / 2) }] };
    }
  }
}
