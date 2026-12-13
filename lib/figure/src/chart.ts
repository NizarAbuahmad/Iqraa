/**
 * The `chart` figure: its gate and its answer-key check. Never repairs; every rule that fails returns null and the
 * caller shows words. The output is rebuilt from an allow-list, so no key the gate does not know survives.
 *
 * A chart prints its SCALE (a bar chart's gridline numbers, a picture graph's key «★ = ٢») and never a datum as a
 * label, and there is no option to print one: reading a column against the scale, or counting a row of symbols, is the
 * skill being asked. The only free text is a category name, which is therefore the one place a number could hide, so a
 * name is letters and single spaces only (no digit, operator or punctuation) and is distinct within its chart.
 *
 * A chart has no unknown (every question reads, compares or computes from it), so it has no leak guard:
 * `chartLeaksAnswer` is false. Nothing printed is a datum. THE ONE EXCEPTION is the pie: the textbook's pie prints the share
 * on every sector (a pie with no labels cannot be read to a number), so every sector but at most one carries its share, and a
 * key equal to a printed share is read off the page: `chartLeaksAnswer` is true for it and the caller drops the drawing.
 *
 * `dot` and `stem-leaf` are the two charts where the DATA is the drawing (dots over their values, leaves beside their
 * stems), so the key of a question about them is by definition read off it; what they print is the axis, or the stems and
 * the leaf digits, and nothing composed: a stem-and-leaf plot has no worked key line («٢ | ٣ = ٢٣» would be a datum).
 *
 * `tally`, `line` and `double-bar` follow the same rule: a tally chart prints no number at all (the strokes are the count),
 * a line graph and a double bar graph print their scale and never a value on a point or a column.
 *
 * `pie`, `histogram` and `box` follow the same rule apart from the pie's shares: a histogram prints its scale and its class
 * labels (never a count on a bar), a box plot its axis (never a value on the five marks: a mark is read against the axis).
 *
 * An `ogive` (cumulative frequency curve) prints its scale and its class boundaries, never a cumulative value. A `density-histogram`
 * (unequal classes) prints its density scale and every edge, never a density or a frequency.
 *
 * Modes: `bar`, `picto`, `dot`, `stem-leaf`, `tally`, `line`, `double-bar`, `pie`, `histogram`, `box`, `ogive` and `density-histogram`; any other mode is refused by `resolveChart`
 * and judged false by `chartAnswerAgrees`: fail closed, never half-handled. Both functions switch on `mode`, so a new mode
 * is one new branch in each.
 */
import { FIGURE_LIMITS as L } from './limits.ts';
import { isNum, isRec, type Rec } from './labels.ts';
import { numberIn } from './numberIn.ts';
import type { ChartFigure, ChartName } from './types.ts';

type BarChart = Extract<ChartFigure, { mode: 'bar' }>;
type PictoChart = Extract<ChartFigure, { mode: 'picto' }>;
type DotChart = Extract<ChartFigure, { mode: 'dot' }>;
type StemChart = Extract<ChartFigure, { mode: 'stem-leaf' }>;
type TallyChart = Extract<ChartFigure, { mode: 'tally' }>;
type LineChart = Extract<ChartFigure, { mode: 'line' }>;
type DbarChart = Extract<ChartFigure, { mode: 'double-bar' }>;
type PieChart = Extract<ChartFigure, { mode: 'pie' }>;
type HistChart = Extract<ChartFigure, { mode: 'histogram' }>;
type BoxChart = Extract<ChartFigure, { mode: 'box' }>;
type OgiveChart = Extract<ChartFigure, { mode: 'ogive' }>;
type DensityChart = Extract<ChartFigure, { mode: 'density-histogram' }>;

const BAR_KEYS = new Set(['kind', 'mode', 'step', 'items']);
const BAR_ITEM_KEYS = new Set(['name', 'value']);
const PICTO_KEYS = new Set(['kind', 'mode', 'symbol', 'each', 'items']);
const PICTO_ITEM_KEYS = new Set(['name', 'n']);
const DOT_KEYS = new Set(['kind', 'mode', 'from', 'to', 'counts']);
const STEM_KEYS = new Set(['kind', 'mode', 'rows']);
const STEM_ROW_KEYS = new Set(['stem', 'leaves']);
const TALLY_KEYS = new Set(['kind', 'mode', 'items']);
const LINE_KEYS = BAR_KEYS;
const DBAR_KEYS = new Set(['kind', 'mode', 'step', 'series', 'items']);
const DBAR_ITEM_KEYS = new Set(['name', 'a', 'b']);
const PIE_KEYS = new Set(['kind', 'mode', 'unit', 'items', 'unknown', 'total']);
const HIST_KEYS = new Set(['kind', 'mode', 'step', 'from', 'width', 'counts']);
const BOX_KEYS = new Set(['kind', 'mode', 'from', 'to', 'tick', 'min', 'q1', 'median', 'q3', 'max']);
const OGIVE_KEYS = new Set(['kind', 'mode', 'step', 'from', 'width', 'cum']);
const DENSITY_KEYS = new Set(['kind', 'mode', 'step', 'edges', 'densities']);

// `-0` is refused: it compares equal to 0 but is not `Object.is`-equal, so a figure holding it would not survive a JSON round trip unchanged.
const isInt = (v: unknown): v is number => isNum(v) && Number.isInteger(v) && !Object.is(v, -0);
const onlyKeys = (o: Rec, allowed: Set<string>): boolean => Object.keys(o).every(k => allowed.has(k));
const oneOf = <T extends string | number>(list: readonly T[], v: unknown): v is T => (list as readonly unknown[]).includes(v);

/** Letters (the label alphabet, without the tatweel) in words of one space between them: no digit, operator or punctuation can be in it. */
const NAME = /^[A-Za-zء-غف-ي]+(?: [A-Za-zء-غف-ي]+)*$/u;
/** `mathText` draws a standalone Latin «x» as «س», which would be a different name on the page than in the figure. */
const STANDALONE_X = /(?<![A-Za-z])x(?![A-Za-z])/;
const isName = (v: unknown, max: number): v is ChartName => typeof v === 'string' && v.length <= max && NAME.test(v) && !STANDALONE_X.test(v);

/** `items` must be a real array of `min..max` plain objects with exactly the allowed keys, distinct names, and a name rule. */
function readItems(raw: unknown, min: number, max: number, nameMax: number, keys: Set<string>): Rec[] | null {
  if (!Array.isArray(raw) || raw.length < min || raw.length > max) return null;
  const seen = new Set<string>();
  const out: Rec[] = [];
  for (const item of raw) {
    if (!isRec(item) || !onlyKeys(item, keys)) return null;
    const name = item['name'];
    if (!isName(name, nameMax) || seen.has(name)) return null;
    seen.add(name);
    out.push(item);
  }
  return out;
}

/** A scale's step: one of the set, an integer. */
const readStep = (v: unknown): number | null => (isInt(v) && oneOf(L.chartSteps, v) ? v : null);
/** A value on a stepped scale: an integer `0..chartValueMax`, a multiple of the step. Shared by every chart that has a scale (bar, line, double-bar). */
const isStepped = (v: unknown, step: number): v is number => isInt(v) && v >= 0 && v <= L.chartValueMax && v % step === 0;
/**
 * The scale must be one the gridlines can label: the axis runs one step above the tallest value (see `layoutBar`), so the
 * tallest value leaves room for that gridline in the maximum. Shared by every chart that has a scale.
 */
const scaleFits = (top: number, step: number): boolean => top / step <= L.chartMaxIntervals - 1;

function resolveBar(raw: Rec): BarChart | null {
  if (!onlyKeys(raw, BAR_KEYS)) return null;
  const step = readStep(raw['step']);
  if (step === null) return null;
  const list = readItems(raw['items'], L.chartBarMin, L.chartBarMax, L.chartBarNameMax, BAR_ITEM_KEYS);
  if (!list) return null;
  const items: BarChart['items'] = [];
  let top = 0;
  for (const it of list) {
    const value = it['value'];
    if (!isStepped(value, step)) return null;
    top = Math.max(top, value);
    items.push({ name: it['name'] as ChartName, value });
  }
  // An all-zero chart draws nothing to read, and a taller scale than the gridlines can label is no scale.
  if (top === 0 || !scaleFits(top, step)) return null;
  return { kind: 'chart', mode: 'bar', step, items };
}

function resolvePicto(raw: Rec): PictoChart | null {
  if (!onlyKeys(raw, PICTO_KEYS)) return null;
  const symbol = raw['symbol'];
  const each = raw['each'];
  if (!oneOf(L.chartSymbols, symbol) || !isInt(each) || !oneOf(L.chartEach, each)) return null;
  const list = readItems(raw['items'], L.chartPictoMin, L.chartPictoMax, L.chartNameMax, PICTO_ITEM_KEYS);
  if (!list) return null;
  const items: PictoChart['items'] = [];
  let total = 0;
  for (const it of list) {
    const n = it['n'];
    if (!isInt(n) || n < 0 || n > L.chartPictoN) return null;
    total += n;
    items.push({ name: it['name'] as ChartName, n });
  }
  if (total < 1 || total > L.chartPictoTotal) return null;
  return { kind: 'chart', mode: 'picto', symbol, each, items };
}

/** `counts` is a real, dense array of integers in `0..max`: a hole reads as `undefined` and fails `isInt`. Returns the total too. */
function readInts(raw: unknown, length: number, max: number): { list: number[]; total: number } | null {
  if (!Array.isArray(raw) || raw.length !== length) return null;
  const list: number[] = [];
  let total = 0;
  for (const v of raw) {
    if (!isInt(v) || v < 0 || v > max) return null;
    list.push(v);
    total += v;
  }
  return { list, total };
}

function resolveDot(raw: Rec): DotChart | null {
  if (!onlyKeys(raw, DOT_KEYS)) return null;
  const from = raw['from'];
  const to = raw['to'];
  if (!isInt(from) || !isInt(to) || from < 0 || to > L.chartDotAxisMax) return null;
  const span = to - from;
  if (span < L.chartDotSpanMin || span > L.chartDotSpanMax) return null;
  const read = readInts(raw['counts'], span + 1, L.chartDotCount);
  if (!read || read.total < 1 || read.total > L.chartDotTotal) return null;
  return { kind: 'chart', mode: 'dot', from, to, counts: read.list };
}

function resolveStem(raw: Rec): StemChart | null {
  if (!onlyKeys(raw, STEM_KEYS)) return null;
  const list = raw['rows'];
  if (!Array.isArray(list) || list.length < L.chartStemMin || list.length > L.chartStemMax) return null;
  const rows: StemChart['rows'] = [];
  let total = 0;
  for (const row of list) {
    if (!isRec(row) || !onlyKeys(row, STEM_ROW_KEYS)) return null;
    const stem = row['stem'];
    // Stems are consecutive: an empty stem in the middle is drawn, never skipped (a skipped stem would hide a gap in the data).
    if (!isInt(stem) || stem < 0 || stem > L.chartStemValueMax || (rows.length > 0 && stem !== rows[rows.length - 1]!.stem + 1)) return null;
    const raws = row['leaves'];
    if (!Array.isArray(raws) || raws.length > L.chartLeavesPerRow) return null;
    const leaves: number[] = [];
    for (const v of raws) {
      // Non-decreasing: a plot is read left to right, and an unsorted one is another figure, not a messier one.
      if (!isInt(v) || v < 0 || v > L.chartLeafMax || (leaves.length > 0 && v < leaves[leaves.length - 1]!)) return null;
      leaves.push(v);
    }
    total += leaves.length;
    rows.push({ stem, leaves });
  }
  if (total < 1 || total > L.chartLeafTotal) return null;
  return { kind: 'chart', mode: 'stem-leaf', rows };
}

function resolveTally(raw: Rec): TallyChart | null {
  if (!onlyKeys(raw, TALLY_KEYS)) return null;
  const list = readItems(raw['items'], L.chartTallyMin, L.chartTallyMax, L.chartTallyNameMax, PICTO_ITEM_KEYS);
  if (!list) return null;
  const items: TallyChart['items'] = [];
  let total = 0;
  for (const it of list) {
    const n = it['n'];
    if (!isInt(n) || n < 0 || n > L.chartTallyN) return null;
    total += n;
    items.push({ name: it['name'] as ChartName, n });
  }
  if (total < 1 || total > L.chartTallyTotal) return null;
  return { kind: 'chart', mode: 'tally', items };
}

function resolveLine(raw: Rec): LineChart | null {
  if (!onlyKeys(raw, LINE_KEYS)) return null;
  const step = readStep(raw['step']);
  if (step === null) return null;
  const list = readItems(raw['items'], L.chartLineMin, L.chartLineMax, L.chartLineNameMax, BAR_ITEM_KEYS);
  if (!list) return null;
  const items: LineChart['items'] = [];
  for (const it of list) {
    const value = it['value'];
    if (!isStepped(value, step)) return null;
    items.push({ name: it['name'] as ChartName, value });
  }
  const values = items.map(i => i.value);
  // A flat line has nothing to read (and every «how much more» is 0); a scale the gridlines cannot label is no scale.
  if (values.every(v => v === values[0]) || !scaleFits(Math.max(...values), step)) return null;
  return { kind: 'chart', mode: 'line', step, items };
}

function resolveDbar(raw: Rec): DbarChart | null {
  if (!onlyKeys(raw, DBAR_KEYS)) return null;
  const step = readStep(raw['step']);
  if (step === null) return null;
  // The legend: exactly two distinct names, in a real array (an object that merely looks like one is refused).
  const named = raw['series'];
  if (!Array.isArray(named) || named.length !== 2) return null;
  const [first, second] = named as unknown[];
  if (!isName(first, L.chartDbarSeriesMax) || !isName(second, L.chartDbarSeriesMax) || first === second) return null;
  const list = readItems(raw['items'], L.chartDbarMin, L.chartDbarMax, L.chartDbarNameMax, DBAR_ITEM_KEYS);
  if (!list) return null;
  const items: DbarChart['items'] = [];
  let top = 0;
  let tied = true;
  for (const it of list) {
    const a = it['a'];
    const b = it['b'];
    if (!isStepped(a, step) || !isStepped(b, step)) return null;
    top = Math.max(top, a, b);
    if (a !== b) tied = false;
    items.push({ name: it['name'] as ChartName, a, b });
  }
  // Two series equal in every category have nothing to compare (this covers all-zero too); the scale must be labellable.
  if (tied || !scaleFits(top, step)) return null;
  return { kind: 'chart', mode: 'double-bar', step, series: [first, second], items };
}

function resolvePie(raw: Rec): PieChart | null {
  if (!onlyKeys(raw, PIE_KEYS)) return null;
  const unit = raw['unit'];
  if (unit !== 'percent' && unit !== 'degree') return null;
  const list = readItems(raw['items'], L.chartPieMin, L.chartPieMax, L.chartPieNameMax, BAR_ITEM_KEYS);
  if (!list) return null;
  const whole = unit === 'percent' ? L.chartPiePercent : L.chartPieDegrees;
  const grain = unit === 'percent' ? 1 : L.chartPieDegreeStep;
  const items: PieChart['items'] = [];
  let sum = 0;
  for (const it of list) {
    const value = it['value'];
    // A sector is at least one grain and leaves room for the others; a share is a whole percent or a multiple of 5 degrees.
    if (!isInt(value) || value < grain || value >= whole || value % grain !== 0) return null;
    sum += value;
    items.push({ name: it['name'] as ChartName, value });
  }
  if (sum !== whole) return null;
  // At most one sector's label is «؟», named by its index (an array or a second key is not one index). An absent key and
  // `undefined` are the same thing; anything else that is not an index is refused.
  const unknown = raw['unknown'];
  const total = raw['total'];
  if (unknown !== undefined && (!isInt(unknown) || unknown >= items.length)) return null;
  if (unknown !== undefined && unknown < 0) return null;
  if (total !== undefined && (!isInt(total) || total < 1 || total > L.chartPieTotalMax)) return null;
  return { kind: 'chart', mode: 'pie', unit, items, ...(unknown !== undefined ? { unknown: unknown as number } : {}), ...(total !== undefined ? { total: total as number } : {}) };
}

function resolveHist(raw: Rec): HistChart | null {
  if (!onlyKeys(raw, HIST_KEYS)) return null;
  const step = readStep(raw['step']);
  if (step === null) return null;
  const from = raw['from'];
  const width = raw['width'];
  if (!isInt(from) || from < 0 || from > L.chartHistFromMax || !isInt(width) || width < 1 || width > L.chartHistWidthMax) return null;
  const list = raw['counts'];
  if (!Array.isArray(list) || list.length < L.chartHistMin || list.length > L.chartHistMax) return null;
  if (from + list.length * width > L.chartHistEnd) return null;
  const counts: number[] = [];
  let top = 0;
  for (const v of list) {
    if (!isStepped(v, step)) return null;
    top = Math.max(top, v);
    counts.push(v);
  }
  if (top === 0 || !scaleFits(top, step)) return null;
  return { kind: 'chart', mode: 'histogram', step, from, width, counts };
}

/**
 * A cumulative frequency curve. Every point sits on a gridline (a multiple of the step), so it is read exactly; a value never falls
 * (a cumulative frequency only grows); the total is at least one step and leaves the scale its one gridline above it.
 */
function resolveOgive(raw: Rec): OgiveChart | null {
  if (!onlyKeys(raw, OGIVE_KEYS)) return null;
  const step = readStep(raw['step']);
  if (step === null) return null;
  const from = raw['from'];
  const width = raw['width'];
  if (!isInt(from) || from < 0 || from > L.chartOgiveFromMax || !isInt(width) || width < 1 || width > L.chartOgiveWidthMax) return null;
  const list = raw['cum'];
  if (!Array.isArray(list) || list.length < L.chartOgiveMin || list.length > L.chartOgiveMax) return null;
  if (from + list.length * width > L.chartOgiveEnd) return null;
  const cum: number[] = [];
  for (const v of list) {
    if (!isInt(v) || v < 0 || v > L.chartOgiveValueMax || v % step !== 0) return null;
    if (cum.length > 0 && v < cum[cum.length - 1]!) return null;
    cum.push(v);
  }
  const total = cum[cum.length - 1]!;
  if (total === 0 || !scaleFits(total, step)) return null;
  return { kind: 'chart', mode: 'ogive', step, from, width, cum };
}

/**
 * A histogram of unequal classes (R-P): bar height = frequency density, area = frequency. Densities are whole numbers on the bar
 * chart's scale (plan finding F2: a decimal scale label is printed nowhere today), so a class's frequency, density × width, is a
 * whole number by construction. Equal widths are the `histogram` mode and are refused here.
 */
function resolveDensity(raw: Rec): DensityChart | null {
  if (!onlyKeys(raw, DENSITY_KEYS)) return null;
  const step = readStep(raw['step']);
  if (step === null) return null;
  const e = raw['edges'];
  const d = raw['densities'];
  if (!Array.isArray(e) || !Array.isArray(d) || d.length < L.chartDensityMin || d.length > L.chartDensityMax || e.length !== d.length + 1) return null;
  const edges: number[] = [];
  for (const v of e) {
    if (!isInt(v) || v < 0 || v > L.chartDensityEnd || (edges.length > 0 && v <= edges[edges.length - 1]!)) return null;
    edges.push(v);
  }
  const widths = edges.slice(1).map((v, i) => v - edges[i]!);
  const narrow = Math.min(...widths);
  const wide = Math.max(...widths);
  if (narrow === wide || wide > L.chartDensityWidthRatio * narrow) return null;
  const densities: number[] = [];
  let top = 0;
  let total = 0;
  for (let i = 0; i < d.length; i++) {
    const v = d[i];
    if (!isStepped(v, step)) return null;
    top = Math.max(top, v);
    total += v * widths[i]!;
    densities.push(v);
  }
  if (top === 0 || !scaleFits(top, step) || total > L.chartDensityTotalMax) return null;
  return { kind: 'chart', mode: 'density-histogram', step, edges, densities };
}

function resolveBox(raw: Rec): BoxChart | null {
  if (!onlyKeys(raw, BOX_KEYS)) return null;
  const tick = raw['tick'];
  if (!isInt(tick) || !oneOf(L.chartBoxTicks, tick)) return null;
  const from = raw['from'];
  const to = raw['to'];
  if (!isInt(from) || !isInt(to) || from < 0 || to > L.chartBoxAxisMax || to <= from) return null;
  // The ticks are the labelled multiples of `tick` from `from` to `to`, so both ends are on one and the axis has a whole number of them.
  if (from % tick !== 0 || to % tick !== 0 || (to - from) / tick > L.chartBoxMaxIntervals) return null;
  const marks: number[] = [];
  for (const k of ['min', 'q1', 'median', 'q3', 'max']) {
    const v = raw[k];
    // On the axis and on a tick: a mark is read against the axis, so it must have a gridline to be read against.
    if (!isInt(v) || v < from || v > to || v % tick !== 0) return null;
    if (marks.length > 0 && v < marks[marks.length - 1]!) return null;
    marks.push(v);
  }
  if (marks[0] === marks[4]) return null;
  return { kind: 'chart', mode: 'box', from, to, tick, min: marks[0]!, q1: marks[1]!, median: marks[2]!, q3: marks[3]!, max: marks[4]! };
}

export function resolveChart(raw: unknown): ChartFigure | null {
  if (!isRec(raw) || raw['kind'] !== 'chart') return null;
  const mode = raw['mode'];
  if (mode === 'bar') return resolveBar(raw);
  if (mode === 'picto') return resolvePicto(raw);
  if (mode === 'dot') return resolveDot(raw);
  if (mode === 'stem-leaf') return resolveStem(raw);
  if (mode === 'tally') return resolveTally(raw);
  if (mode === 'line') return resolveLine(raw);
  if (mode === 'double-bar') return resolveDbar(raw);
  if (mode === 'pie') return resolvePie(raw);
  if (mode === 'histogram') return resolveHist(raw);
  if (mode === 'box') return resolveBox(raw);
  if (mode === 'ogive') return resolveOgive(raw);
  if (mode === 'density-histogram') return resolveDensity(raw);
  // Any other mode is not a chart this build knows.
  return null;
}

/** A key with exactly one «=» («x = 34») is judged by what follows it; anything else is left whole (as the other kinds read it). */
const rhs = (a: string): string => {
  const p = a.split('=');
  return p.length === 2 ? p[1]! : a;
};
/** A signed zero («-0», «−0», «- 0.0») and the non-finite spellings never agree with a chart: no count or reading is either. */
const NEGATIVE_ZERO = /^\s*[-−–]\s*[0٠]+(?:[.٫][0٠]*)?\s*$/;
const NON_FINITE = /^\s*[-+−]?\s*(?:infinity|inf|nan|∞)\s*$/i;

const sums = (v: number[]): number => v.reduce((a, b) => a + b, 0);
/** The pairwise differences (always positive or zero) and sums of the values: «how many more», «how many in all». */
function pairs(v: number[], into: Set<number>): void {
  for (let i = 0; i < v.length; i++) {
    for (let j = i + 1; j < v.length; j++) into.add(Math.abs(v[i]! - v[j]!)).add(v[i]! + v[j]!);
  }
}

/** The numbers a bar chart's own data determine, and nothing else. */
function barDetermined(f: BarChart): Set<number> {
  const v = f.items.map(i => i.value);
  const ok = new Set<number>(v);
  const total = sums(v);
  const hi = Math.max(...v);
  const lo = Math.min(...v);
  ok.add(total).add(hi).add(lo).add(hi - lo).add(v.length).add(f.step);
  if (total % v.length === 0) ok.add(total / v.length);
  pairs(v, ok);
  return ok;
}

/**
 * The numbers a picture graph determines: each row in animals (n × each) and in symbols (n), the key, the totals, and the
 * same comparisons of both (max, min, range, pairwise differences and sums), because «how many more stars?» counts symbols
 * and «how many more animals?» counts what they stand for.
 */
function pictoDetermined(f: PictoChart): Set<number> {
  const n = f.items.map(i => i.n);
  const v = n.map(k => k * f.each);
  const ok = new Set<number>([...v, ...n]);
  ok.add(f.each).add(sums(v)).add(sums(n)).add(v.length);
  for (const list of [v, n]) {
    const hi = Math.max(...list);
    const lo = Math.min(...list);
    ok.add(hi).add(lo).add(hi - lo);
    pairs(list, ok);
  }
  return ok;
}

/**
 * What a list of data determines: its size, extremes, range, median (an even count gives a .5), every value that ties for
 * the mode, the number of distinct values, and the mean ONLY when it is exactly representable with one decimal (sum × 10 is
 * a multiple of the count: 26.5, 2.8). «To at most one decimal» means exactly, never rounded: a mean of 2.75 or 7.2727… is
 * not determined at all, so a key rounded to 2.8 or 7.3 is judged false, not accepted as «close». Both `dot` and
 * `stem-leaf` read their data off the drawing.
 */
function dataDetermined(data: number[], into: Set<number>): void {
  const s = [...data].sort((a, b) => a - b);
  const n = s.length;
  const lo = s[0]!;
  const hi = s[n - 1]!;
  const mid = n >> 1;
  into.add(n).add(lo).add(hi).add(hi - lo).add(n % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2);
  const tally = new Map<number, number>();
  for (const v of s) tally.set(v, (tally.get(v) ?? 0) + 1);
  const top = Math.max(...tally.values());
  for (const [v, k] of tally) if (k === top) into.add(v);
  into.add(tally.size);
  const sum = sums(s);
  if ((sum * 10) % n === 0) into.add(Math.round((sum * 10) / n) / 10);
}

/** A dot plot: each count, each value that has a dot, the data's statistics, and the differences and sums of the counts. */
function dotDetermined(f: DotChart): Set<number> {
  const ok = new Set<number>(f.counts);
  const data: number[] = [];
  f.counts.forEach((c, i) => {
    if (c > 0) ok.add(f.from + i);
    for (let k = 0; k < c; k++) data.push(f.from + i);
  });
  dataDetermined(data, ok);
  pairs(f.counts, ok);
  return ok;
}

/** A stem-and-leaf plot: each row's leaf count, the number of stems, every datum (10 × stem + leaf), the data's statistics, the differences and sums of the leaf counts. */
function stemDetermined(f: StemChart): Set<number> {
  const counts = f.rows.map(r => r.leaves.length);
  const ok = new Set<number>(counts);
  ok.add(f.rows.length);
  const data: number[] = [];
  for (const r of f.rows) for (const l of r.leaves) data.push(10 * r.stem + l);
  for (const d of data) ok.add(d);
  dataDetermined(data, ok);
  pairs(counts, ok);
  return ok;
}

/**
 * A tally chart: each row's count, the total, the extremes and range, the number of rows, the differences and sums of the
 * counts, and what the grouping in fives makes of a row (its full groups, `⌊n / 5⌋`, and the strokes left over, `n mod 5`).
 */
function tallyDetermined(f: TallyChart): Set<number> {
  const n = f.items.map(i => i.n);
  const ok = new Set<number>(n);
  const hi = Math.max(...n);
  const lo = Math.min(...n);
  ok.add(sums(n)).add(hi).add(lo).add(hi - lo).add(n.length);
  for (const k of n) ok.add(Math.floor(k / 5)).add(k % 5);
  pairs(n, ok);
  return ok;
}

/** A line graph: each point's value, the extremes and range, the number of points, the step, the largest rise between neighbours, the differences and sums of any two points. */
function lineDetermined(f: LineChart): Set<number> {
  const v = f.items.map(i => i.value);
  const ok = new Set<number>(v);
  const hi = Math.max(...v);
  const lo = Math.min(...v);
  ok.add(hi).add(lo).add(hi - lo).add(v.length).add(f.step);
  for (let i = 1; i < v.length; i++) if (v[i]! > v[i - 1]!) ok.add(v[i]! - v[i - 1]!);
  pairs(v, ok);
  return ok;
}

/**
 * A double bar graph: each column, `a + b` and `|a − b|` of a category, the total of each series, the largest gap, the
 * extremes of all the columns, the number of categories, the step, and the differences and sums of any two columns.
 */
function dbarDetermined(f: DbarChart): Set<number> {
  const a = f.items.map(i => i.a);
  const b = f.items.map(i => i.b);
  const all = [...a, ...b];
  const ok = new Set<number>(all);
  let gap = 0;
  for (const i of f.items) {
    ok.add(i.a + i.b).add(Math.abs(i.a - i.b));
    gap = Math.max(gap, Math.abs(i.a - i.b));
  }
  ok.add(sums(a)).add(sums(b)).add(gap).add(Math.max(...all)).add(Math.min(...all)).add(f.items.length).add(f.step);
  pairs(all, ok);
  return ok;
}

/**
 * A pie: the missing sector (the whole less the shares shown), the number of sectors, each printed share, the differences and sums of
 * any two printed shares, and, when a total is printed, the count each sector stands for — only when that is a whole number
 * (`value × total / whole`). A printed share is determined (it is on the page) and a key equal to one is a LEAK (`chartLeaksAnswer`).
 */
function pieShown(f: PieChart): number[] {
  return f.items.filter((_, i) => i !== f.unknown).map(i => i.value);
}
function pieDetermined(f: PieChart): Set<number> {
  const whole = f.unit === 'percent' ? L.chartPiePercent : L.chartPieDegrees;
  const shown = pieShown(f);
  const ok = new Set<number>(shown);
  ok.add(f.items.length);
  pairs(shown, ok);
  if (f.unknown !== undefined) ok.add(whole - sums(shown));
  if (f.total !== undefined) for (const i of f.items) if ((i.value * f.total) % whole === 0) ok.add((i.value * f.total) / whole);
  return ok;
}

/**
 * A histogram: each count, the total, the extremes and range of the counts, the number of classes, the class width, the running sum of
 * counts from the first class up to class i and from class i up, and the differences and sums of any two counts. The `step` is a scale
 * (like the picture graph's key it is printed), and a class bound is a label: neither is a quantity the data determines.
 */
function histDetermined(f: HistChart): Set<number> {
  const c = f.counts;
  const ok = new Set<number>(c);
  const hi = Math.max(...c);
  const lo = Math.min(...c);
  ok.add(sums(c)).add(hi).add(lo).add(hi - lo).add(c.length).add(f.width);
  for (let i = 0; i < c.length; i++) ok.add(sums(c.slice(0, i + 1))).add(sums(c.slice(i)));
  pairs(c, ok);
  return ok;
}

/** A box plot: each of the five marks, the range, the IQR, the four spreads between marks, the number of labelled ticks, and the differences and sums of any two marks. */
function boxDetermined(f: BoxChart): Set<number> {
  const m = [f.min, f.q1, f.median, f.q3, f.max];
  const ok = new Set<number>(m);
  ok.add(f.max - f.min).add(f.q3 - f.q1).add(f.median - f.min).add(f.max - f.median).add(f.q1 - f.min).add(f.max - f.q3);
  ok.add((f.to - f.from) / f.tick + 1);
  pairs(m, ok);
  return ok;
}

/**
 * What a cumulative frequency curve determines (R-O): the cumulative frequency at each printed upper boundary (the last is the
 * total) and one class's frequency (two neighbouring points). Nothing read BETWEEN points (a median, a quartile, a percentile) is
 * here: it is an estimate no gate can call wrong, so a bare-number key for it drops the drawing.
 */
function ogiveDetermined(f: OgiveChart): Set<number> {
  const ok = new Set<number>(f.cum);
  f.cum.forEach((c, i) => ok.add(c - (i === 0 ? 0 : f.cum[i - 1]!)));
  return ok;
}

/** Each class's frequency: its density times its width. */
const densityFrequencies = (f: DensityChart): number[] => f.densities.map((v, i) => v * (f.edges[i + 1]! - f.edges[i]!));
/** What a density histogram determines as a number (R-P): each class's frequency and the total. A density alone is not here. */
function densityDetermined(f: DensityChart): Set<number> {
  const fr = densityFrequencies(f);
  return new Set<number>([...fr, sums(fr)]);
}
/** The index of the ONE tallest bar, or null when two tie. */
function densestIndex(f: DensityChart): number | null {
  const top = Math.max(...f.densities);
  const at = f.densities.indexOf(top);
  return f.densities.lastIndexOf(top) === at ? at : null;
}

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
/**
 * A key made only of digits, separators (`. , ٫ ، ٬`), signs, degree marks, whitespace, a slash and a percent sign: it IS a number, or
 * it is a mess, never words. A fraction («13/2», «3 1/2») and a percent («7%», «٧٪») are in it on purpose and read as `NaN`
 * (see `readNumber`): they are not read, and a key that is not read must not keep the drawing.
 */
const NUMERIC_ONLY = /^[0-9.,٫،٬+\-−–\s°\/%٪]*$/;
/** «0x6», «1e1», «-1E+1»: spellings a programmer reads as a number and a teacher never writes as an answer. Never read, never agree. */
const HEX_OR_EXPONENT = /^[+\-−–]?\s*(?:0[xX][0-9a-fA-F]+|\d+(?:\.\d*)?[eE][+\-−–]?\d+)$/;
const DECIMAL = /^\+?(\d*)(?:([.,٫])(\d*))?$/;
/**
 * The number a key is, `null` when it is words (not judged), and `NaN` when it is made of numbers but cannot be read as ONE
 * (judged: `NaN` is in no determined set, so it never agrees). Fail closed.
 *
 * `numberIn` reads «23.5» and «٢٣.٥» (a Latin point) but not «23,5», «٢٣٫٥» (the Arabic decimal separator) or «.5»: those came
 * back as «words», and a words key is not judged, so a wrong median spelled the way an Arabic keyboard spells it would have
 * kept its drawing. So a numeric key is read here: one number, optionally led by «+», with at most one decimal separator
 * (`.`, `,` or `٫`) and no whitespace inside. These are refused, because they are ambiguous and never agree:
 *  - whitespace inside the key («4, 5» is a list of two answers, not 4.5; «4 5»; «23 .5»);
 *  - the Arabic comma «،» and the Arabic thousands separator «٬» (list and grouping marks, never decimals);
 *  - a comma followed by exactly three digits («1,000», «1,500», «12,345»): a thousands spelling, and nothing a chart
 *    determines is that large;
 *  - two separators («12,5,3», «1.2.3»), any minus sign (a count, a value or a difference is never negative) and a lone sign;
 *  - a fraction or a percent («13/2», «3 1/2», «7%»): no fraction is read, so none can be judged, and one is never kept on trust;
 *  - a hexadecimal or exponent spelling («0x6», «1e1»).
 * A key with any letter, word or other symbol («12 apples», «الإجابة سبعة», «≈ 4», «x = 4 or 5») is still not judged.
 */
function readNumber(t: string): number | null {
  const latin = t.replace(/[٠-٩]/g, d => String(ARABIC_DIGITS.indexOf(d)));
  if (HEX_OR_EXPONENT.test(latin.trim())) return NaN;
  if (!NUMERIC_ONLY.test(latin) || !/\d/.test(latin)) return numberIn(t);
  const s = latin.replace(/°/g, '').trim();
  if (/\s/.test(s)) return NaN;
  const m = DECIMAL.exec(s);
  if (!m || !(m[1] || m[3])) return NaN;
  if (m[2] === ',' && m[3]!.length === 3) return NaN;
  return Number(`${m[1] || '0'}.${m[3] || '0'}`);
}

/** «140–149», «140-149», «١٤٠–١٤٩», spaces around the dash allowed: two runs of digits and one dash. Only a hyphen or an en dash is a class label; an em dash or a minus sign makes the key range-shaped and refused. */
const CLASS_RANGE = /^\s*([0-9٠-٩]+)\s*([-–—−])\s*([0-9٠-٩]+)\s*$/;
/**
 * A histogram's «which class?» key is the class's own label, `lo–hi` with `lo = from + i·width` and `hi = lo + width − 1`
 * (final review I1: the offline `hist_tallest` family keys it so, and a number-only key that is not one number used to fail closed
 * and drop the drawing, leaving the stem with no data). `true` when the key is exactly one class label, `false` when it looks like a
 * range and is not one (wrong bounds, a tail, a width-1 «7–7», which the drawing prints as «7»), `null` when it is not range-shaped
 * at all (the other rules judge it). A class label is the reading, never a leak.
 */
function classLabelKey(f: HistChart, t: string): boolean | null {
  const m = CLASS_RANGE.exec(t);
  if (!m) return wrappedLabelKey(t, (lo, hi) => histClass(f, lo, hi));
  const digits = (s: string) => Number(s.replace(/[٠-٩]/g, d => String(ARABIC_DIGITS.indexOf(d))));
  if (m[2] !== '-' && m[2] !== '–') return false;
  return histClass(f, digits(m[1]!), digits(m[3]!));
}
/** Is `lo–hi` one of the histogram's own class labels (`hi = lo + width − 1`; a width-1 class is one number, never a range)? */
function histClass(f: HistChart, lo: number, hi: number): boolean {
  if (f.width < 2 || hi !== lo + f.width - 1) return false;
  const i = (lo - f.from) / f.width;
  return Number.isInteger(i) && i >= 0 && i < f.counts.length;
}

/**
 * «Which class has the greatest frequency density?» is answered with the class's two edges as the drawing prints them, «lo–hi»
 * (a hyphen or an en dash). True only for the unique densest class; false for any other range; null when the key is not
 * range-shaped (the number rules judge it).
 */
function densityLabelKey(f: DensityChart, t: string): boolean | null {
  const m = CLASS_RANGE.exec(t);
  if (!m) return wrappedLabelKey(t, (lo, hi) => densityClass(f, lo, hi));
  if (m[2] !== '-' && m[2] !== '–') return false;
  const digits = (s: string) => Number(s.replace(/[٠-٩]/g, c => String(ARABIC_DIGITS.indexOf(c))));
  return densityClass(f, digits(m[1]!), digits(m[3]!));
}
/** Are `lo` and `hi` the two edges of the ONE densest class? */
function densityClass(f: DensityChart, lo: number, hi: number): boolean {
  const i = f.edges.indexOf(lo);
  return i >= 0 && f.edges[i + 1] === hi && densestIndex(f) === i;
}

const latinDigits = (s: string): string => s.replace(/[٠-٩]/g, d => String(ARABIC_DIGITS.indexOf(d)));
/**
 * A class range written anywhere in a key that also holds words: «الفئة 20-40», «20-40 دقيقة», «the class 20–40», «من 20 إلى 40»,
 * «from 20 to under 40», «between 20 and 40», «بين 20 و 40». Applied to Latin digits. Final fix round I4: the bare-range rule is
 * anchored, so a wrong or non-existent class wrapped in words used to count as «words» and keep the drawing.
 */
const WRAPPED_RANGE = /(\d+)\s*(?:([-–—−])|(?:إلى|الى|حتى|to|until)\s*(?:(?:أقل|اقل)\s+من\s*|under\s+|below\s+|less\s+than\s+)?)\s*(\d+)|(?:بين|between)\s+(\d+)\s+(?:و|and)\s*(\d+)/gi;
/**
 * The same label rule for a key that holds words and a range: `null` when it holds no range (the other rules judge it) and for a key
 * made only of digits and separators (the number rules read that, exactly as before); otherwise every range it names must be the
 * same one and a real class label (a hyphen or an en dash, never an em dash or a minus sign, as for a bare range). Two different
 * ranges name two classes, which is no one answer.
 */
function wrappedLabelKey(t: string, isLabel: (lo: number, hi: number) => boolean): boolean | null {
  const s = latinDigits(t);
  if (NUMERIC_ONLY.test(s)) return null;
  const found = [...s.matchAll(WRAPPED_RANGE)].map(m => ({ lo: Number(m[1] ?? m[4]), hi: Number(m[3] ?? m[5]), dashOk: m[2] === undefined || m[2] === '-' || m[2] === '–' }));
  if (found.length === 0) return null;
  const { lo, hi } = found[0]!;
  return found.every(r => r.dashOk && r.lo === lo && r.hi === hi) && isLabel(lo, hi);
}
/** An approximation marker anywhere in a key: «≈ ~ ≃ تقريبًا تقريبا حوالي نحو approx approximately about around». */
const APPROXIMATION = /[≈~≃]|تقريب|حوالي|نحو|\bapprox(?:imately)?\b|\babout\b|\baround\b/i;
/** A number FOLLOWED by a word: «35 students», «35 طالبًا», «35 min», «35 (approx.)». A word BEFORE the number («a = b = 4») is not this. */
const NUMBER_THEN_WORD = /^\s*[-−–+]?\d+(?:[.,٫]\d+)?\s*[(\[]?\s*[A-Za-z\u0600-\u06FF]/;
/**
 * A key of an `ogive` or a `density-histogram` that carries an approximation marker or a unit word after its number («≈35», «حوالي 35»,
 * «35 students», «35 (approx.)») is judged as the NUMBER inside it, not passed as «words» (final fix round I4): `null` when the key is
 * neither (or holds no digit), `NaN` when it holds more than one number or a percent or fraction (one value it is not: never agrees),
 * else the number as `readNumber` reads it. A word before the number («الإجابة 35», «a = b = 4») is still not judged.
 */
function numberInWords(t: string): number | null {
  const s = latinDigits(t);
  if (!APPROXIMATION.test(s) && !NUMBER_THEN_WORD.test(s)) return null;
  const tokens = s.match(/[-−–+]?\d+(?:[.,٫]\d+)?/g);
  if (tokens === null) return null;
  if (tokens.length > 1 || /[%٪\/]/.test(s)) return NaN;
  return readNumber(tokens[0]!);
}

/**
 * Does a bare-number answer key fit the chart? Narrow on purpose: an answer in words (or with more than one «=») cannot
 * be judged and passes. A number must be one the data determines (see `barDetermined`, `pictoDetermined`, `dotDetermined`,
 * `stemDetermined`, `tallyDetermined`, `lineDetermined`, `dbarDetermined`), and `-0` and a non-finite number never agree. A mode this build does not know is judged false: a
 * drawing is kept only for a key it can vouch for.
 */
export function chartAnswerAgrees(f: ChartFigure, answer: string): boolean {
  const t = rhs(answer);
  if (NEGATIVE_ZERO.test(t) || NON_FINITE.test(t)) return false;
  const mode: string = f.mode;
  if (mode === 'histogram') {
    const label = classLabelKey(f as HistChart, t);
    if (label !== null) return label;
  }
  if (mode === 'density-histogram') {
    const label = densityLabelKey(f as DensityChart, t);
    if (label !== null) return label;
  }
  const determined = mode === 'bar' ? barDetermined(f as BarChart)
    : mode === 'picto' ? pictoDetermined(f as PictoChart)
    : mode === 'dot' ? dotDetermined(f as DotChart)
    : mode === 'stem-leaf' ? stemDetermined(f as StemChart)
    : mode === 'tally' ? tallyDetermined(f as TallyChart)
    : mode === 'line' ? lineDetermined(f as LineChart)
    : mode === 'double-bar' ? dbarDetermined(f as DbarChart)
    : mode === 'pie' ? pieDetermined(f as PieChart)
    : mode === 'histogram' ? histDetermined(f as HistChart)
    : mode === 'box' ? boxDetermined(f as BoxChart)
    : mode === 'ogive' ? ogiveDetermined(f as OgiveChart)
    : mode === 'density-histogram' ? densityDetermined(f as DensityChart)
    : null;
  if (determined === null) return false;
  const n = readNumber(t);
  if (n === null) {
    // the two class-interval modes judge a key that wraps a number in words by the number (final fix round I4)
    const inWords = mode === 'ogive' || mode === 'density-histogram' ? numberInWords(t) : null;
    return inWords === null ? true : Number.isFinite(inWords) && determined.has(inWords);
  }
  return Number.isFinite(n) && determined.has(n);
}

/**
 * A chart prints a scale (a number the data is read against) and never a datum as a label, so for every mode but one there is no
 * printed number a key could be: reading a column against the scale or counting symbols is the question, not a leak.
 *
 * THE PIE is the exception: it prints the share on every sector but at most one, so a key equal to a printed share is read straight
 * off the page, and a key equal to the unknown's own value is not (unless another printed share happens to be the same number, which
 * is then on the page too). A key that is not one plain number (words, a fraction, a percent, a list, `-0`) is not a printed share.
 */
export function chartLeaksAnswer(f: ChartFigure, answer: string): boolean {
  if (f.mode !== 'pie') return false;
  const t = rhs(answer);
  if (NEGATIVE_ZERO.test(t) || NON_FINITE.test(t)) return false;
  const n = readNumber(t);
  return n !== null && Number.isFinite(n) && pieShown(f).includes(n);
}
