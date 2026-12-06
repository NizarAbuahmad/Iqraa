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

/** Open on purpose: `resolveFigure` returns null for a kind this build does not know. */
export type Figure = CoordinateFigure | AnglesFigure;
