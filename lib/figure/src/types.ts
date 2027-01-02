import type { PictureFigure } from './pictures.ts';

export type FunctionGraph = {
  kind: 'function-graph';
  /** Latin, variable `x`. */
  functions: { expr: string; label?: string }[];
  /** The domain drawn. */
  x: [number, number];
  /** The range drawn; fitted to the samples when absent. */
  y?: [number, number];
  /** Marked points: the model gives only x, the y is computed on the curve. */
  points?: { at: number; label: string; on?: number }[];
};

export type VectorsFigure = {
  kind: 'vectors';
  vectors: { from: [number, number]; to: [number, number]; label?: string }[];
  /** Dashed horizontal and vertical parts of each vector. */
  components?: boolean;
};

/** A figure drawn on the coordinate plane — the ones `layoutFigure` lays out. */
export type CoordinateFigure = FunctionGraph | VectorsFigure;

/**
 * An arc between two adjacent rays, counter-clockwise from `from` to `to` (indices into `rays`).
 * Exactly one mark: a given measure («٣٠°»), a linear expression in x («(3x+5)°»),
 * an unknown (printed only as its letter or «؟») or the right-angle square.
 */
export type AngleArc = { from: number; to: number; given?: number; expr?: string; unknown?: string; right?: true };

/**
 * Rays from one vertex, drawn to scale. `deg` is a direction in whole degrees counter-clockwise from the
 * right (0–359); two opposite rays are a straight line. The picture is to scale, so a measure can be
 * approximated by eye or protractor — the gate stops it being *printed*, not being measured.
 */
export type AnglesFigure = {
  kind: 'angles';
  vertex?: string;
  rays: { deg: number; label?: string }[];
  arcs: AngleArc[];
};

export type ShapeUnit = 'cm' | 'm';
/** One length. `value` sizes the drawing; `show` decides what is printed: «٥ سم» (`given`), only its letter (`unknown`), nothing (`none`). */
export type Len = { value: number; show: 'given' | 'unknown' | 'none'; letter?: string };

/**
 * A plane shape drawn to scale. At most one length is unknown and at least one is given. The gate stops an
 * unknown's value being *printed*, not being measured with a ruler (as with angles).
 */
export type ShapeFigure =
  /** w along the bottom, h up the right side; vertices A,B,C,D from bottom-left, counter-clockwise. */
  | { kind: 'shape'; shape: 'rectangle'; unit: ShapeUnit; w: Len; h: Len; vertices?: string[] }
  /** base along the bottom; height dashed from the apex with a right-angle mark; foot = % along the base (0–100, default 50). Vertices: bottom-left, bottom-right, apex. */
  | { kind: 'shape'; shape: 'triangle'; unit: ShapeUnit; base: Len; height: Len; foot?: number; vertices?: string[] }
  /** legs a (horizontal) and b (vertical), right angle at the bottom-left, hypotenuse c. Vertices: bottom-left (right angle), bottom-right, top. */
  | { kind: 'shape'; shape: 'right-triangle'; unit: ShapeUnit; a: Len; b: Len; c: Len; vertices?: string[] }
  /** the radius or the diameter drawn as a segment from/through the centre. */
  | { kind: 'shape'; shape: 'circle'; unit: ShapeUnit; measure: 'radius' | 'diameter'; len: Len; center?: string };

/** What is marked on one side of a triangle: equal-side ticks (sides sharing a count are equal) and/or a printed length (whole units, never to scale of its own). */
export type TriangleSideMark = { ticks?: 1 | 2 | 3; given?: number };
/**
 * What is marked at one corner: equal-angle arcs (corners sharing a count are equal) and at most one of a right-angle square,
 * a printed measure (whole degrees 1-179, never 90) or an unknown (one letter or «?»). A corner with arcs only is a plain equal-angle mark.
 */
export type TriangleAngleMark = { arcs?: 1 | 2 | 3; right?: true; given?: number; unknown?: string };
/** `vertices` in order a, b, c: side ab joins a and b, bc joins b and c, ca joins c and a; the corner `a` is opposite side bc. */
export type TriangleSpec = {
  vertices: [string, string, string];
  sides?: Partial<Record<'ab' | 'bc' | 'ca', TriangleSideMark>>;
  angles?: Partial<Record<'a' | 'b' | 'c', TriangleAngleMark>>;
};
/**
 * One or two labelled triangles with the marks of a congruence, isosceles or angle-sum question: given measures, a right angle,
 * equal-side ticks, equal-angle arcs and at most one unknown angle. Each triangle is drawn to scale from its own angles (the
 * marks decide them: a right angle, equal arcs or ticks, the 180° sum), so a protractor reads what the marks say. The gate stops
 * an unknown's value being *printed*, not being measured (as with angles and shapes).
 */
export type TrianglesFigure = {
  kind: 'triangles';
  /** Required when any side prints a length. */
  unit?: ShapeUnit;
  triangles: TriangleSpec[];
};

/** A marked point on a number line. `given` prints its value under its tick; `unknown` prints only «؟» above the dot, and its value is printed nowhere. */
export type LinePoint = { at: number; show: 'given' | 'unknown'; letter?: string /* '?' only, and only when unknown */ };

/**
 * A number line drawn to scale, for the early grades: whole numbers only, ticks every `step`, points and jump arcs on ticks.
 * `labels` says which ticks print their value (ends only, every tick, none); an unknown point's tick never prints.
 * The gate stops an unknown's value being *printed*, not being measured with a ruler (as with angles and shapes).
 */
export type NumberLineFigure = {
  kind: 'number-line';
  /** Integers, 0 <= from < to <= 1000. */
  from: number;
  to: number;
  /** One of 1, 2, 5, 10, 20, 50, 100; (to - from) % step === 0; at most 20 intervals. */
  step: number;
  labels: 'ends' | 'every' | 'none';
  /** 1–3, distinct `at`, each on a tick and none on an end; at most one unknown. */
  points?: LinePoint[];
  /** 1–10 arcs above the line, each endpoint on a tick, from !== to, chained (jump[i].to === jump[i+1].from), all one direction. */
  jumps?: { from: number; to: number }[];
};

/**
 * Counting objects, drawn with no text at all: the count IS the question's data, so nothing prints it and the alt
 * text never states it. Tens rods sit left of ones cubes (not mirrored in Arabic).
 */
export type CountersFigure =
  /** tens 0–9 rods, ones 0–9 cubes, tens + ones >= 1. */
  | { kind: 'counters'; mode: 'base-ten'; tens: number; ones: number; hundreds?: number }
  /** `frames` defaults to 1 (a frame is 10 cells, 5 across and 2 down); filled 0..10*frames, in reading order. */
  | { kind: 'counters'; mode: 'ten-frame'; filled: number; frames?: 1 | 2 }
  /** 1–4 groups, n 1–20, crossed 0..n (the first `crossed` objects get an X), total n <= 20. */
  | { kind: 'counters'; mode: 'groups'; shape: 'circle' | 'square' | 'star'; groups: { n: number; crossed?: number }[]; paired?: true; icon?: string };

/**
 * A category's name: the only free text in a figure. 1-14 Arabic or Latin letters and single spaces, no digit, operator or
 * punctuation (a name must not be able to carry a number), distinct within a chart.
 */
export type ChartName = string;

/**
 * Data charts. A chart prints its SCALE (gridline numbers, the key «★ = ٢») and never a datum as a label: reading a bar
 * against the scale, or counting a row of symbols, is the skill. The alt text states the scale and never a value or a count.
 */
export type ChartFigure =
  /** 2-6 columns, left to right in item order (not mirrored in Arabic); values integers 0-100, each a multiple of `step`, max / step <= 10, not all zero, names <= 8 chars. */
  | { kind: 'chart'; mode: 'bar'; step: number; items: { name: ChartName; value: number }[] }
  /** 2-8 rows; n integer 0-10 symbols a row, 1-40 in all; one symbol stands for `each` (1, 2, 5 or 10), printed in the key. */
  | { kind: 'chart'; mode: 'picto'; symbol: 'star' | 'circle' | 'square' | 'cloud'; each: number; items: { name: ChartName; n: number }[] }
  /** Dots stacked over an integer axis: `from` and `to` integers 0-100, `to - from` 1-12, every integer on the axis labelled; `counts[i]` (0-8) dots over `from + i`, 1-40 dots in all. */
  | { kind: 'chart'; mode: 'dot'; from: number; to: number; counts: number[] }
  /** 2-8 rows; stems consecutive increasing integers 0-99 (an empty row in the middle is legal); leaves digits 0-9 non-decreasing, at most 10 a row, 1-40 in all. Printed under the header «الساق | الورقة»; no composed key line. */
  | { kind: 'chart'; mode: 'stem-leaf'; rows: { stem: number; leaves: number[] }[] }
  /** 2-6 rows (names <= 8); `n` integer 0-25 tallies a row, 1-80 in all. Drawn as strokes, every fifth a slash across four; NO number is printed. */
  | { kind: 'chart'; mode: 'tally'; items: { name: ChartName; n: number }[] }
  /** 3-6 points (names <= 8) joined by a line, left to right in item order; values integers 0-100, each a multiple of `step`, max / step <= 9, not all equal. Prints the scale and no value on a point. */
  | { kind: 'chart'; mode: 'line'; step: number; items: { name: ChartName; value: number }[] }
  /** 2-4 categories (names <= 8) of two columns each, drawn in the order `series[0]` then `series[1]` (a legend; the second series is hatched); a, b integers 0-100, multiples of `step`, max / step <= 9, not all zero, not equal in every category. Prints the scale and no value on a column. */
  | { kind: 'chart'; mode: 'double-bar'; step: number; series: [ChartName, ChartName]; items: { name: ChartName; a: number; b: number }[] }
  /** 2-6 sectors (names <= 10), drawn from 12 o'clock clockwise, each to scale. `percent`: integers 1-99 summing to 100; `degree`: multiples of 5 in 5-355 summing to 360. Every sector prints its share EXCEPT `unknown` (an index, at most one), which prints «؟» (its value stays here, printed nowhere). `total` (an integer 1-1000) is a printed caption «المجموع: N», a given. */
  | { kind: 'chart'; mode: 'pie'; unit: 'percent' | 'degree'; items: { name: ChartName; value: number }[]; unknown?: number; total?: number }
  /** 2-8 classes, class i is [from + i * width, from + (i + 1) * width - 1], bars touching; `from` 0-900, `width` 1-100, `from + classes * width <= 1000`; counts integers 0-100, multiples of `step`, max / step <= 9, not all zero. Prints the scale and the class labels and no count on a bar. */
  | { kind: 'chart'; mode: 'histogram'; step: number; from: number; width: number; counts: number[] }
  /** A cumulative frequency curve: 3-8 classes of one `width` (1-100), the first starting at `from` (0-900), from + classes × width <= 1000.
   *  `cum[i]` is the cumulative frequency at the upper boundary from + (i + 1) × width; the curve starts at (from, 0).
   *  Integers 0-200, each a multiple of `step`, never smaller than the one before; the last (the total) at least one step and at most 9 steps.
   *  Prints the scale, the caption and every class boundary, and NO cumulative value. */
  | { kind: 'chart'; mode: 'ogive'; step: number; from: number; width: number; cum: number[] }
  /** A histogram of unequal classes: class i runs from edges[i] up to (not including) edges[i + 1]; 3-6 classes, `edges` 4-7 strictly
   *  increasing integers 0-1000, widths not all equal, the widest at most 4 times the narrowest. A bar's height is `densities[i]`
   *  (integers 0-100, multiples of `step`, the tallest at most 9 steps, not all 0); its area densities[i] × width is the class's
   *  frequency (a whole number by construction); the total frequency is at most 999. Prints the density scale, the caption and every
   *  edge, and NO density or frequency. */
  | { kind: 'chart'; mode: 'density-histogram'; step: number; edges: number[]; densities: number[] }
  /** A box-and-whisker plot on an axis `from`..`to` (integers 0-200, `to` > `from`) with a label at every `tick` (1, 2, 5 or 10; at most 12 intervals); min <= q1 <= median <= q3 <= max integers inside the axis, each a multiple of `tick`, min < max. Prints the axis and no value on the five marks. */
  | { kind: 'chart'; mode: 'box'; from: number; to: number; tick: number; min: number; q1: number; median: number; q3: number; max: number };

/**
 * The 1-100 number chart for the early grades: rows of ten, every number printed EXCEPT the blank cells, which are
 * the question (the answer is the number that belongs there). `startRow` is the 0-based first row shown (row r holds
 * 10r+1 .. 10r+10) and `rows` how many rows, so a window of the board is a figure too. Shaded cells are highlighted
 * (a pattern to continue, a cell to move from) and are always printed. Reading order is left to right, in Arabic too.
 */
export type HundredChartFigure = {
  kind: 'hundred-chart';
  /** Integer 0-9. */
  startRow: number;
  /** Integer 1-10, startRow + rows <= 10. */
  rows: number;
  /** Numbers in the window, distinct, 0-10 of them, drawn blank. */
  hidden: number[];
  /** Numbers in the window, distinct, 0-20 of them, never also hidden, drawn highlighted. At least one cell is hidden or shaded. */
  shaded: number[];
};

/**
 * A fact triangle for the early grades: three corner numbers related by one operation (`top = left + right` for `add`,
 * `top = left × right` for `mul`), with exactly one corner hidden. The hidden corner is the question, so its number is
 * drawn nowhere. The sign of the operation sits between the two bottom corners.
 */
export type FactTriangleFigure = {
  kind: 'fact-triangle';
  /** Integers 0 to `triangleMax`; in a `mul` triangle `left` and `right` are at least 1. */
  top: number;
  left: number;
  right: number;
  op: 'add' | 'mul';
  hidden: 'top' | 'left' | 'right';
};

/**
 * A whole number times a one- or two-digit number, written stacked as the Grade 5 book teaches it (see `columnMult.ts`). Unsolved it
 * prints only the problem; `solved: true` adds the carries (one-digit multiplier), the partial products and the product.
 */
export type ColumnMultFigure = {
  kind: 'column-mult';
  /** Integer 10-9999. */
  a: number;
  /** Integer 2-9, or 11-99 with no zero digit. */
  b: number;
  /** Only ever `true`; absent means unsolved. */
  solved?: true;
};

/** A line: through two named points, or (one name) the tangent at a point on the circle. */
export type CircleLine = [string] | [string, string];

/** An angle at `at` between the rays to `from` and `to` (a point's name, or `A+` / `A-` along the tangent at A). */
export type CircleAngle = { at: string; from: string; to: string; given?: number; unknown?: string };

/**
 * A circle with points on it, the lines between them and the angles they make. Drawn to scale: a printed measure is the
 * angle actually drawn and sides ticked equal are equal. An unknown prints only its letter.
 */
export type CircleFigure = {
  kind: 'circle';
  /** The centre's name, when it is drawn. */
  center?: string;
  /** Points on the circle, at whole degrees counter-clockwise from the right. */
  points: { label: string; deg: number }[];
  /** Points off the circle, where two lines meet. */
  outside?: { label: string; meet: [CircleLine, CircleLine] }[];
  segments: [string, string][];
  /** Tangent lines drawn at these points. */
  tangents?: string[];
  /** Segments marked as equal in length. */
  ticks?: [string, string][];
  angles: CircleAngle[];
};

/** Open on purpose: `resolveFigure` returns null for a kind this build does not know. */
export type Figure = CoordinateFigure | AnglesFigure | ShapeFigure | TrianglesFigure | NumberLineFigure | CountersFigure | ChartFigure | HundredChartFigure | FactTriangleFigure | ColumnMultFigure | CircleFigure | PictureFigure;
