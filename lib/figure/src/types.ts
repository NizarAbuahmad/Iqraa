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

/** Open on purpose: `resolveFigure` returns null for a kind this build does not know. */
export type Figure = CoordinateFigure | AnglesFigure | ShapeFigure | NumberLineFigure;
