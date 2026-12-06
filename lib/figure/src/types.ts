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

export type NumberLine = {
  kind: 'number-line';
  from: number;
  to: number;
  /** 1, 2, 5 or 10. */
  step: number;
  /** A tick the child starts on; drawn as a dot. */
  start?: number;
  /** Chained: each jump starts where the previous one landed. */
  jumps?: { from: number; by: number }[];
};

export type TenFrame = {
  kind: 'ten-frame';
  /** 1 or 2 frames; `filled + added <= 10` in each. `added` is drawn only in the answer view. */
  frames: { filled: number; added: number }[];
};

export type HundredChart = {
  kind: 'hundred-chart';
  /** 0-based first row of the window shown (row 0 holds 1–10). */
  startRow: number;
  rows: number;
  /** Cells drawn blank in a question. */
  hidden: number[];
  shaded: number[];
  /** `by` is ±1 or ±10; the landing cell is blank in a question. */
  arrows: { from: number; by: number }[];
};

export type FactTriangle = {
  kind: 'fact-triangle';
  top: number;
  left: number;
  right: number;
  /** `add`: top = left + right. `mul`: top = left × right. */
  op: 'add' | 'mul';
  /** The corner drawn empty in a question. */
  hidden?: 'top' | 'left' | 'right';
};

export type EarlyFigure = NumberLine | TenFrame | HundredChart | FactTriangle;

/** The two kinds drawn on a coordinate plane. */
export type PlaneFigure = FunctionGraph | VectorsFigure;

/** Open on purpose: `resolveFigure` returns null for a kind this build does not know. */
export type Figure = PlaneFigure | EarlyFigure;
