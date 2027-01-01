/**
 * Deck visuals — one spec, three renderers.
 *
 * The deck has three renderers (live presenter, HTML→PDF, PPTX) and until now
 * only one of them could show a graph: `type: 'graph'` slides carry GeoGebra
 * commands, which are an iframe, so both exports fell back to printing
 * `f(x)=x^2` as text next to a note apologising that the graph is interactive
 * inside the app. The most valuable picture in a maths deck was missing from
 * the file teachers actually put on the projector.
 *
 * **The rule this module exists to enforce:** a visual is *data*, never a live
 * embed. Data can be drawn as SVG, as a native PowerPoint chart, or as
 * react-native-svg. An iframe can only be one of those, so it dies at the
 * export boundary.
 *
 * **The union is open on purpose.** `plot` and `chart` cover mathematics,
 * financial literacy, statistics and physics. Chemistry needs `flow` and
 * `figure`; Arabic and English need annotated text; art needs an exemplar set.
 * Those are not designed here — guessing at them from subjects that do not
 * exist yet would be wrong in expensive ways. Adding a kind must stay additive,
 * which is why every renderer is required to skip kinds it does not know
 * rather than throw: decks generated next year still have to open in an export
 * path written today.
 */

// ─── The block ───────────────────────────────────────────────────────────────

export type PlotSeries = {
  label: string;
  /** Sampled points, already in domain units. */
  points: { x: number; y: number }[];
};

export type VisualBlock =
  | {
      kind: 'plot';
      series: PlotSeries[];
      xLabel?: string;
      yLabel?: string;
      caption?: string;
    }
  | {
      kind: 'chart';
      chartType: 'bar' | 'pie' | 'line';
      categories: string[];
      values: number[];
      caption?: string;
    }
  | {
      /**
       * A built-in drawing from `@workspace/figure` (a number line, counters, a hundred chart, a fact triangle),
       * already gated: build one only through `usableSlideVisual`. A figure has one view, whatever the slide's
       * reveal state is, so a slide that asks must carry one whose blank stays blank (the gate's question role);
       * there is no answer view yet.
       */
      kind: 'figure';
      figure: Figure;
    };

/** Kinds this build can draw. Renderers check this before drawing. */
export const KNOWN_VISUAL_KINDS = ['plot', 'chart', 'figure'] as const;

/**
 * A slide's `visual` as a figure block, or null. `asks` is a question or challenge slide (and the worked
 * example), which may leave something for the class to find; any other slide teaches and takes only a complete
 * drawing. The server gates the same way before it stores anything; this is the app's own check of what arrived,
 * from a pool, a saved deck or a model, and it accepts a bare figure or an already wrapped block.
 */
export function usableSlideVisual(raw: unknown, asks: boolean): Extract<VisualBlock, { kind: 'figure' }> | null {
  const figure = slideFigure(raw, asks ? 'question' : 'teaching');
  return figure ? { kind: 'figure', figure } : null;
}

export function isRenderableVisual(v: VisualBlock | undefined): v is VisualBlock {
  return !!v && (KNOWN_VISUAL_KINDS as readonly string[]).includes(v.kind);
}

// ─── Expression sampling ─────────────────────────────────────────────────────

import { compileExpression, figureAsks, figureSvg, resolveFigure, slideFigure, type CompiledExpression, type Figure } from '@workspace/figure';
export { compileExpression, type CompiledExpression };

export type SampleOptions = {
  from?: number;
  to?: number;
  steps?: number;
  /**
   * Drop points further than this from the axis.
   *
   * `tan` does not return Infinity near π/2 — it returns something like 1e15,
   * which is finite, so the existing filter keeps it. One such point sets the
   * y-range for the whole slide and flattens every other curve on it into a
   * horizontal line. Dropping the point leaves a gap at the asymptote, which
   * is the same thing this sampler already does for a hyperbola and is what
   * the mathematics actually looks like.
   */
  maxAbsY?: number;
};

/** Two full cycles: enough to read the period off the wall, few enough to see. */
const TRIG_SPAN = 2 * Math.PI;

/**
 * Sampling window for a command, widened for trig.
 *
 * The default −5..5 is right for the polynomials the books are full of, and
 * wrong for a wave: it cuts `sin` mid-cycle and makes `tan` look like noise.
 * Exported so the choice is testable rather than buried in a caller.
 */
export function sampleOptionsFor(command: string): SampleOptions {
  if (!/\b(sin|cos|tan)\s*\(/i.test(command)) return {};
  return {
    from: -TRIG_SPAN,
    to: TRIG_SPAN,
    // ~3° per step. At 80 the wave visibly corners at its peaks on a projector.
    steps: 240,
    // Past ±10 a tan branch is off the top of the slide anyway.
    maxAbsY: 10,
  };
}

/**
 * Sample an expression into points, dropping anything not finite.
 *
 * Asymptotes and negative roots produce Infinity/NaN at some x; those points
 * are omitted rather than clamped, so a hyperbola simply has a gap instead of
 * a vertical line the maths does not contain.
 */
export function samplePlot(
  expression: string,
  { from = -5, to = 5, steps = 80, maxAbsY }: SampleOptions = {},
): { x: number; y: number }[] | null {
  const f = compileExpression(expression);
  if (!f || steps < 2 || !(to > from)) return null;
  const points: { x: number; y: number }[] = [];
  const dx = (to - from) / (steps - 1);
  for (let i = 0; i < steps; i++) {
    const x = from + i * dx;
    const y = f(x);
    if (y === null || !Number.isFinite(y)) continue;
    if (maxAbsY !== undefined && Math.abs(y) > maxAbsY) continue;
    points.push({ x, y });
  }
  // Two points is a line segment, not a curve — below that there is nothing
  // worth projecting.
  return points.length >= 2 ? points : null;
}

/**
 * Rewrite an equation so the curve it names can be sampled.
 *
 * The textbook does not write its systems as `y = …`. It writes «x − y = 1»,
 * «4y − 8x = −21», «y − x² = 7 − 5x» — general form, y buried in the middle —
 * and until this existed every one of those extracted nothing and drew
 * nothing, which is why a system question could carry a full set of equations
 * and still project a blank slide.
 *
 * **No symbolic algebra.** Anything linear in y is `a(x)·y + b(x) = 0`, so
 * three evaluations of the SAME compiled expression recover it exactly:
 * substitute y = 0, 1, 2 as literals, and
 *
 *     b = E(x, 0)      a = E(x, 1) − E(x, 0)      y = −b / a
 *
 * The third evaluation is the guard, not a spare: `E(x, 2)` must equal
 * `2a + b` or the equation is not linear in y and this must refuse it. That is
 * what stops «x² + y² = 5» being silently mangled into a line — a circle is
 * quadratic in y, fails the check, and returns null instead of a confident
 * wrong curve on a projector.
 */
function solveLinearInY(equation: string): CompiledExpression | null {
  const [lhs, rhs, ...extra] = equation.split('=');
  if (extra.length > 0 || lhs === undefined || rhs === undefined) return null;
  if (!/y/i.test(equation)) return null;

  // E(x, y) = lhs − (rhs). Substituting a literal for y keeps this inside the
  // existing single-variable compiler, which is the whole point: no second
  // evaluator to keep in step with the first.
  const withY = (value: number) =>
    compileExpression(`(${lhs.replace(/y/gi, `(${value})`)})-((${rhs.replace(/y/gi, `(${value})`)}))`);
  const e0 = withY(0);
  const e1 = withY(1);
  const e2 = withY(2);
  if (!e0 || !e1 || !e2) return null;

  const coefficients = (x: number) => {
    const b = e0(x);
    const one = e1(x);
    const two = e2(x);
    if (b === null || one === null || two === null) return null;
    if (!Number.isFinite(b) || !Number.isFinite(one) || !Number.isFinite(two)) return null;
    const a = one - b;
    // Linearity, checked at this very x rather than assumed from a sample
    // elsewhere: 2a + b is what E(x, 2) must be.
    const scale = Math.max(1, Math.abs(two), Math.abs(b), Math.abs(a));
    if (Math.abs(two - (2 * a + b)) > 1e-9 * scale) return null;
    return { a, b };
  };

  // A curve that is not linear in y anywhere is not this function's business.
  // Probed at several x rather than one: `xy = 1` is linear in y everywhere,
  // while a quadratic can coincidentally satisfy the check at a single point.
  const probes = [-2.3, -0.7, 0.9, 2.6];
  if (!probes.every(x => coefficients(x) !== null)) return null;

  return (x: number) => {
    const c = coefficients(x);
    // `a === 0` is a vertical line (x = 3): a real curve, but not one y = f(x)
    // can express, so the point is dropped rather than sent to Infinity.
    if (!c || c.a === 0) return null;
    const y = -c.b / c.a;
    // Negating a zero intercept yields -0, which plots identically but is not
    // `Object.is`-equal to 0 — a surprise waiting in any caller that compares.
    return y === 0 ? 0 : y;
  };
}

/**
 * The y-value function a plot command names, however the equation is written.
 *
 * Explicit definitions keep the existing string path so `samplePlot` and its
 * tests are untouched; everything else goes through the linear-in-y solver
 * above. Returns null for anything this build cannot draw — a circle, a
 * vertical line, prose — so the caller shows nothing rather than something
 * wrong.
 */
export function curveFromCommand(command: string): CompiledExpression | null {
  const explicit = expressionFromCommand(command);
  if (explicit) return compileExpression(explicit);
  const normalised = command
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/[−–—]/g, '-')
    .replace(/×/g, '*')
    .trim();
  if (!/x/i.test(normalised)) return null;
  return solveLinearInY(normalised);
}

/** `samplePlot`, for a curve already compiled rather than named by a string. */
export function sampleCurve(
  f: CompiledExpression,
  { from = -5, to = 5, steps = 80, maxAbsY }: SampleOptions = {},
): { x: number; y: number }[] | null {
  if (steps < 2 || !(to > from)) return null;
  const points: { x: number; y: number }[] = [];
  const dx = (to - from) / (steps - 1);
  for (let i = 0; i < steps; i++) {
    const x = from + i * dx;
    const y = f(x);
    if (y === null || !Number.isFinite(y)) continue;
    if (maxAbsY !== undefined && Math.abs(y) > maxAbsY) continue;
    points.push({ x, y });
  }
  return points.length >= 2 ? points : null;
}

/**
 * `f(x)=x^2-5x+6` / `y = 2x + 1` → the right-hand side.
 * Returns null for anything that is not a single-variable definition, so a
 * GeoGebra command this module cannot plot simply produces no visual.
 */
export function expressionFromCommand(command: string): string | null {
  const normalised = command
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/[−–—]/g, '-')
    .replace(/×/g, '*')
    .trim();
  // f, g and h as well as y: extractGraphCommands emits all four, and a
  // second curve on the same axes (`g(x)=x+1` beside `f(x)=x^2`) is exactly
  // the comparison a teacher draws by hand.
  const m = normalised.match(/^(?:[fgh]\s*\(\s*x\s*\)|y)\s*=\s*(.+)$/i);
  const body = (m?.[1] ?? '').trim();
  if (!body || !/x/i.test(body)) return null;
  return compileExpression(body) ? body : null;
}

// ─── Shared geometry ─────────────────────────────────────────────────────────
// Computed once here so the SVG, the PowerPoint chart and the on-screen
// presenter cannot drift into drawing subtly different pictures.

export type PlotGeometry = {
  width: number;
  height: number;
  /** Series mapped into pixel space, ready to become a polyline or path. */
  series: { label: string; points: { x: number; y: number }[] }[];
  /** Pixel position of the axes, when zero falls inside the visible range. */
  axisX: number | null;
  axisY: number | null;
  domain: { minX: number; maxX: number; minY: number; maxY: number };
};

export function plotGeometry(
  block: Extract<VisualBlock, { kind: 'plot' }>,
  width: number,
  height: number,
  padding = 28,
): PlotGeometry | null {
  const all = block.series.flatMap(s => s.points);
  if (all.length < 2) return null;

  const xs = all.map(p => p.x);
  const ys = all.map(p => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  let minY = Math.min(...ys);
  let maxY = Math.max(...ys);
  // A flat line would divide by zero and collapse to the top edge.
  if (maxY - minY < 1e-9) { minY -= 1; maxY += 1; }

  const w = width - padding * 2;
  const h = height - padding * 2;
  const toPx = (p: { x: number; y: number }) => ({
    x: padding + ((p.x - minX) / (maxX - minX)) * w,
    // SVG y grows downward; maths does not.
    y: padding + h - ((p.y - minY) / (maxY - minY)) * h,
  });

  return {
    width,
    height,
    series: block.series.map(s => ({ label: s.label, points: s.points.map(toPx) })),
    axisY: minX <= 0 && maxX >= 0 ? padding + ((0 - minX) / (maxX - minX)) * w : null,
    axisX: minY <= 0 && maxY >= 0 ? padding + h - ((0 - minY) / (maxY - minY)) * h : null,
    domain: { minX, maxX, minY, maxY },
  };
}

// ─── SVG ─────────────────────────────────────────────────────────────────────
// The HTML/PDF renderer. Inline SVG rather than an <img>, so the curve is
// vector-sharp when a teacher prints the deck or projects the PDF, and so
// there is no asset to fetch and race (the reason hero images were missing
// from exports until the load wait was added to share.ts).

const SERIES_COLORS = ['#1B6B62', '#C2410C', '#4F46E5', '#B91C1C'];

function esc(s: string): string {
  return s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
}

function num(n: number): string {
  // Two decimals keeps the markup readable and well under any precision that
  // matters at projector resolution.
  return Number.isFinite(n) ? n.toFixed(2) : '0';
}

/** The colour of the i-th series or category — shared by every renderer. */
export function seriesColor(i: number): string {
  return SERIES_COLORS[i % SERIES_COLORS.length]!;
}

/** A chart laid out in pixel space, ready to become SVG or react-native-svg. */
export type ChartGeometry =
  | {
      kind: 'pie';
      slices: { d: string; fill: string; label: string }[];
      /** One row per slice, beside the pie: a pie with no legend is coloured wedges and a guess. */
      legend: { label: string; fill: string; x: number; y: number }[];
    }
  | {
      kind: 'bars';
      bars: {
        x: number; y: number; w: number; h: number; fill: string;
        label: string; labelX: number; labelY: number;
        /** The bar's own number, above it: 12 and 120 draw the same height. */
        value: string; valueY: number;
      }[];
    };

/**
 * Where a chart's bars or slices go. Categorical data has no shared geometry
 * with a plot, so it is laid out here rather than through plotGeometry — and
 * laid out ONCE: the presenter used to carry its own bar loop, which drew a pie
 * as unlabeled bars and labelled nothing, so a finance lesson's budget split
 * projected as four anonymous rectangles while the PDF of the same deck showed
 * a pie. Returns null when there is nothing honest to draw.
 */
export function chartGeometry(
  block: Extract<VisualBlock, { kind: 'chart' }>,
  width: number,
  height: number,
): ChartGeometry | null {
  const { categories, values } = block;
  if (!categories.length || categories.length !== values.length) return null;
  const pad = 30;
  const w = width - pad * 2;
  const h = height - pad * 2;

  if (block.chartType === 'pie') {
    const total = values.reduce((s, v) => s + Math.max(0, v), 0);
    if (total <= 0) return null;
    // The pie takes the first ~60% of the width and the legend the rest.
    const r = Math.min(w * 0.6, h) / 2;
    const cx = pad + w * 0.3;
    const cy = height / 2;
    let angle = -Math.PI / 2;
    const slices = values.map((v, i) => {
      const sweep = (Math.max(0, v) / total) * Math.PI * 2;
      const fill = seriesColor(i);
      // A single category is the whole circle, and an arc whose end meets its
      // start collapses to nothing — draw it as two half-circles instead.
      if (sweep >= Math.PI * 2 - 1e-9) {
        const d = `M ${num(cx - r)} ${num(cy)} A ${num(r)} ${num(r)} 0 1 1 ${num(cx + r)} ${num(cy)} A ${num(r)} ${num(r)} 0 1 1 ${num(cx - r)} ${num(cy)} Z`;
        return { d, fill, label: categories[i]! };
      }
      const x1 = cx + r * Math.cos(angle);
      const y1 = cy + r * Math.sin(angle);
      angle += sweep;
      const x2 = cx + r * Math.cos(angle);
      const y2 = cy + r * Math.sin(angle);
      const large = sweep > Math.PI ? 1 : 0;
      const d = `M ${num(cx)} ${num(cy)} L ${num(x1)} ${num(y1)} A ${num(r)} ${num(r)} 0 ${large} 1 ${num(x2)} ${num(y2)} Z`;
      return { d, fill, label: categories[i]! };
    });
    const legend = categories.map((label, i) => ({
      // Figure first: the legend is pinned left-to-right (see `chartSvg`), and a
      // trailing «%» beside Arabic has two plausible reading orders. This has one.
      label: `${Math.round((Math.max(0, values[i]!) / total) * 100)}% ${label}`,
      fill: seriesColor(i),
      x: pad + w * 0.66,
      y: pad + 14 + i * 28,
    }));
    return { kind: 'pie', slices, legend };
  }

  const max = Math.max(...values, 0);
  if (max <= 0) return null;
  const slot = w / categories.length;
  const barW = slot * 0.6;
  const bars = values.map((v, i) => {
    const bh = (Math.max(0, v) / max) * h;
    const x = pad + i * slot + (slot - barW) / 2;
    return {
      x, y: pad + h - bh, w: barW, h: bh, fill: seriesColor(i),
      label: categories[i]!, labelX: x + barW / 2, labelY: height - 10,
      value: String(Math.round(v * 100) / 100), valueY: pad + h - bh - 6,
    };
  });
  return { kind: 'bars', bars };
}

/** A chart's bars/slices as SVG, from the same geometry the presenter draws. */
function chartSvg(block: Extract<VisualBlock, { kind: 'chart' }>, width: number, height: number): string {
  const g = chartGeometry(block, width, height);
  if (!g) return '';
  if (g.kind === 'pie') {
    return g.slices.map(s => `<path d="${s.d}" fill="${s.fill}" opacity="0.9"/>`).join('')
      + g.legend.map(l =>
        `<rect x="${num(l.x)}" y="${num(l.y - 13)}" width="15" height="15" rx="3" fill="${l.fill}"/>`
        // direction="ltr": in a right-to-left page SVG flips what `start` means, and
        // the label ran leftwards across its own swatch. The label's Arabic still
        // shapes right-to-left inside it; only where it begins is pinned.
        + `<text x="${num(l.x + 22)}" y="${num(l.y)}" font-size="17" direction="ltr" text-anchor="start" fill="#374151">${esc(l.label)}</text>`).join('');
  }
  return g.bars
    .map(b =>
      `<rect x="${num(b.x)}" y="${num(b.y)}" width="${num(b.w)}" height="${num(b.h)}" fill="${b.fill}" rx="3"/>`
      + `<text x="${num(b.labelX)}" y="${num(b.labelY)}" font-size="15" text-anchor="middle" fill="#4B5563">${esc(b.label)}</text>`
      + `<text x="${num(b.labelX)}" y="${num(b.valueY)}" font-size="15" font-weight="bold" text-anchor="middle" fill="#374151">${esc(b.value)}</text>`)
    .join('');
}

/**
 * Render a visual block to a standalone SVG string.
 *
 * Returns '' for a kind this build does not know, so an older export path
 * silently omits a future block rather than throwing on a deck it did not
 * expect. That degradation is the contract that keeps the union open.
 */
export function visualToSvg(block: VisualBlock, width = 640, height = 340, lang: 'ar' | 'en' = 'ar'): string {
  if (!isRenderableVisual(block)) return '';
  if (block.kind === 'figure') return figureSvg(block.figure, { lang, width, height });
  const open = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="100%" role="img">`;

  if (block.kind === 'chart') {
    const body = chartSvg(block, width, height);
    return body ? `${open}${body}</svg>` : '';
  }

  const g = plotGeometry(block, width, height);
  if (!g) return '';

  const axes = [
    g.axisX !== null
      ? `<line x1="0" y1="${num(g.axisX)}" x2="${width}" y2="${num(g.axisX)}" stroke="#9CA3AF" stroke-width="1"/>`
      : '',
    g.axisY !== null
      ? `<line x1="${num(g.axisY)}" y1="0" x2="${num(g.axisY)}" y2="${height}" stroke="#9CA3AF" stroke-width="1"/>`
      : '',
  ].join('');

  const curves = g.series
    .map((s, i) => {
      const color = seriesColor(i);
      const d = s.points.map(p => `${num(p.x)},${num(p.y)}`).join(' ');
      return `<polyline points="${d}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`;
    })
    .join('');

  const legend = g.series.length > 1
    ? g.series
        .map((s, i) => {
          const color = seriesColor(i);
          return `<text x="12" y="${18 + i * 16}" font-size="12" fill="${color}">${esc(s.label)}</text>`;
        })
        .join('')
    : '';

  return `${open}${axes}${curves}${legend}</svg>`;
}

// ─── Slide → visual ──────────────────────────────────────────────────────────

/** Structural, so this module stays free of the deck's own imports. */
export type VisualSource = {
  type?: string;
  graphCommands?: string[] | undefined;
  visual?: VisualBlock | undefined;
  /** The visual is the answer: draw it only after the reveal. */
  fromBook?: boolean | undefined;
  visualOnReveal?: boolean | undefined;
};

/**
 * The visual an export (PDF slides, PowerPoint) draws for a slide. A
 * `visualOnReveal` visual — ارسم's curve, which IS the answer — is drawn only
 * on a page that prints its answer too: a challenge slide with an answer, on
 * its answer page (`showAnswer`; see `exportPages` in deckReveal.ts). Anywhere
 * else it would hand the class the answer on the question face.
 */
export function visualForExport(
  slide: VisualSource & { answer?: string | undefined },
  showAnswer = true,
): VisualBlock | null {
  if (slide.visualOnReveal && !(showAnswer && slide.type === 'challenge' && slide.answer)) return null;
  return visualForSlide(slide);
}

/**
 * The visual a slide should draw, if any.
 *
 * Deriving this at render time rather than baking it into the deck means decks
 * teachers saved *before* this existed gain their plots too: a `graph` slide
 * has always carried its GeoGebra commands, and those are enough to sample a
 * curve from. An explicit `visual` wins when the generator supplied one.
 *
 * Returns null when nothing can be drawn honestly — a GeoGebra command outside
 * the plottable subset (`Circle(...)`, a trig function) produces no picture
 * rather than a wrong one.
 */
export function visualForSlide(slide: VisualSource): VisualBlock | null {
  // A figure is re-gated here, with the role its slide plays: a saved or pooled deck is not trusted to hold one
  // the gate would still accept, and a layout function must never see data it was not built for.
  if (slide.visual?.kind === 'figure') {
    const asks = slide.type === 'question' || slide.type === 'challenge';
    // The book's own drawing may be of any kind the gate passes (a chart, angles, a shape). The narrower
    // list is for drawings a model put on a slide. A teaching slide still draws nothing left to find.
    if (slide.fromBook) {
      const figure = resolveFigure(slide.visual.figure);
      return figure && (asks || !figureAsks(figure)) ? { kind: 'figure', figure } : null;
    }
    return usableSlideVisual(slide.visual, asks);
  }
  if (isRenderableVisual(slide.visual)) return slide.visual;

  const commands = slide.graphCommands ?? [];
  if (!commands.length) return null;

  const series: PlotSeries[] = [];
  // One window for the whole slide, not one per curve: every series is drawn
  // against the same axes, so a line sampled −5..5 beside a wave sampled
  // −2π..2π would stop short of the edge and read as a rendering bug.
  const options = sampleOptionsFor(commands.join(' '));
  for (const command of commands) {
    const curve = curveFromCommand(command);
    if (!curve) continue;
    const points = sampleCurve(curve, options);
    if (points) series.push({ label: command, points });
  }
  return series.length ? { kind: 'plot', series } : null;
}

// ─── Chart written by the model ──────────────────────────────────────────────

/**
 * A chart the model put on a slide, or null when it is not one this build can
 * draw honestly.
 *
 * The model is asked for a `visual` only when the teacher's description or
 * pasted source contains real figures — it must never invent them — so what
 * arrives here is untrusted: a ragged pair of arrays, a string where a number
 * should be, a negative bar, a pie of shares that add to nothing. Each of those
 * drew a broken or misleading picture on a wall in front of a class, so this
 * refuses all of them and returns a clean copy of the rest. Same fail-closed
 * posture as `extractChartData`: no chart beats a wrong one.
 *
 * Only bar and pie: `line` is in the type for the future but every renderer
 * draws it as bars today, which would misstate a trend.
 */
export function usableChartVisual(raw: unknown): VisualBlock | null {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const v = raw as Record<string, unknown>;
  if (v.kind !== 'chart') return null;
  if (v.chartType !== 'bar' && v.chartType !== 'pie') return null;
  if (!Array.isArray(v.categories) || !Array.isArray(v.values)) return null;
  if (v.categories.length !== v.values.length) return null;
  if (v.categories.length < 2 || v.categories.length > MAX_CATEGORIES) return null;

  const categories = v.categories.map(c => (typeof c === 'string' ? c.trim() : ''));
  if (categories.some(c => !c || c.length > 40)) return null;
  // «٢٥» arrives from a model as often as 25 — read both, nothing else.
  const values = v.values.map(n => {
    if (typeof n === 'number') return n;
    if (typeof n === 'string' && /^\s*[0-9٠-٩]+(?:[.,٫][0-9٠-٩]+)?\s*$/.test(n)) {
      const latin = n.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[,٫]/, '.');
      return Number(latin);
    }
    return NaN;
  });
  if (values.some(n => !Number.isFinite(n) || n < 0)) return null;
  if (!values.some(n => n > 0)) return null;
  if (new Set(categories).size !== categories.length) return null;

  // A pie redraws its values as shares of their own total, so «45%, 30%» came
  // out as 60/40 beside text saying 45 and 30. Only a whole stays a pie; bars
  // never misstate a number.
  const total = values.reduce((a, b) => a + b, 0);
  const chartType = v.chartType === 'pie' && Math.abs(total - 100) > 5 ? 'bar' : v.chartType;
  const caption = typeof v.caption === 'string' ? v.caption.trim() : '';
  return {
    kind: 'chart',
    chartType,
    categories,
    values,
    ...(caption ? { caption } : {}),
  };
}

// ─── Chart extraction ────────────────────────────────────────────────────────

/** More than this and the bars are too thin to read from the back row. */
const MAX_CATEGORIES = 8;
/** Fewer than this is a sentence containing a number, not a dataset. */
const MIN_CATEGORIES = 3;

/**
 * Pull labelled quantities out of lesson prose — a budget split, a set of
 * percentages — so financial-literacy and statistics lessons get a chart.
 *
 * **The hard part is not finding numbers, it is refusing them.** A statistics
 * lesson says «أوجد المتوسط الحسابي للبيانات: 2، 4، 6، 8»; charting that would
 * produce four unlabelled bars that mean nothing. A worked example says «بعد 3
 * سنوات». Both contain numbers and neither is a dataset.
 *
 * So every value must carry its own text label, and there must be at least
 * three of them. Everything else returns null and the deck simply has no
 * chart — the same fail-closed posture the sampler and the verifier take. A
 * chart is a claim about data; an invented one is worse than none.
 */
export function extractChartData(
  text: string,
): { categories: string[]; values: number[] } | null {
  if (!text) return null;

  const categories: string[] = [];
  const values: number[] = [];
  const seen = new Set<string>();

  // Arabic comma, Latin comma, newline and bullets all separate items in the
  // books; '.' does not, because it ends sentences and appears in decimals.
  for (const raw of text.split(/[،,\n•]/)) {
    // Drop an intro phrase: «وزّع الدخل كالآتي: السكن 200» carries its first
    // item behind a colon, and without this that item is silently lost —
    // which also skews a percentage split away from summing to 100.
    const segment = raw.replace(/^[^:：]*[:：]\s*/, '').trim();
    if (!segment) continue;

    // label  then  number  then an optional unit (%, دينار, JD).
    const m = segment.match(
      /^(?:[-–—]\s*)?([\p{L}][\p{L}\sً-ْ]{1,29}?)\s*[:：]?\s*(\d+(?:[.,]\d+)?)\s*(?:%|٪|دينار|د\.?أ\.?|JOD|JD)?\.?$/u,
    );
    if (!m) continue;

    const label = m[1]!.trim();
    const value = Number(m[2]!.replace(',', '.'));
    // A label that is itself a number word would come through the letter class
    // above; a non-finite or non-positive value has nothing to draw.
    if (!Number.isFinite(value) || value <= 0) continue;
    if (label.length < 2) continue;
    // Repeated labels mean the pattern matched something that is not a
    // breakdown — two bars called the same thing cannot both be right.
    const key = label.replace(/\s+/g, ' ');
    if (seen.has(key)) return null;
    seen.add(key);

    categories.push(label);
    values.push(value);
    if (categories.length > MAX_CATEGORIES) return null;
  }

  return categories.length >= MIN_CATEGORIES ? { categories, values } : null;
}

/**
 * A chart block for a lesson, when its text unambiguously contains one.
 *
 * Percentages become a pie because they are parts of a whole; anything else
 * becomes bars. Returns null far more often than not, which is the point.
 */
export function chartForLesson(text: string, caption?: string): VisualBlock | null {
  const data = extractChartData(text);
  if (!data) return null;
  const looksLikeShares =
    /[%٪]/.test(text) && Math.abs(data.values.reduce((s, v) => s + v, 0) - 100) < 2;
  return {
    kind: 'chart',
    chartType: looksLikeShares ? 'pie' : 'bar',
    categories: data.categories,
    values: data.values,
    ...(caption ? { caption } : {}),
  };
}
