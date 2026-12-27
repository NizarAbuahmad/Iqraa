/**
 * Turns a figure into drawing primitives in a small coordinate box, so `ArtFigure.tsx` only has to paint them and this
 * file can be tested under bare `node --test`. Pure: no React Native import. A figure never carries a colour of its own
 * beyond its named one, and every primitive is outlined in INK so a pale colour is not lost against the paper.
 */
import { COLOURS, INK, toneHex, type Figure, type Size, type StrokeStyle, type Token } from '@workspace/curriculum/art';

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
  }
}
