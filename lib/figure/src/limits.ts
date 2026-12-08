export const FIGURE_LIMITS = {
  maxFunctions: 3,
  maxExprChars: 60,
  maxPoints: 4,
  maxVectors: 5,
  maxXWidth: 40,
  maxXAbs: 50,
  maxYHeight: 200,
  maxYAbs: 1000,
  maxCoord: 12,
  maxBytes: 1500,
  samples: 200,
  minFiniteShare: 0.8,
  /** Narrower than this a domain has no readable grid and no visible curve. */
  minXWidth: 0.5,
  minYHeight: 0.1,
  /** A sample this large cannot be laid out or labelled; the figure is refused. */
  maxSampleAbs: 1e9,
  /** Angles: rays from one vertex. */
  minRays: 2,
  maxRays: 4,
  maxArcs: 4,
  /** Closer than this two rays and the arc between them have no readable room for a letter. */
  minRaySep: 15,
  /** An expression `ax+b`: the coefficient and the constant. */
  maxCoefficient: 9,
  maxConstant: 180,
  /** Shapes: a length is a whole number of units, and the longer main dimension is at most this many times the shorter. */
  maxShapeLen: 100,
  maxShapeRatio: 6,
  maxFoot: 100,
  shapeUnits: ['cm', 'm'],
  /** Number lines: whole numbers up to this, ticks every one of these steps, at most this many intervals, points and jumps. */
  maxLineValue: 1000,
  lineSteps: [1, 2, 5, 10, 20, 50, 100],
  maxLineIntervals: 20,
  maxLinePoints: 3,
  maxLineJumps: 10,
  lineLabels: ['ends', 'every', 'none'],
  /** Counters: tens rods and ones cubes are single digits, a frame holds 10 cells, a figure has at most 4 groups and 20 objects. */
  maxCounterDigit: 9,
  counterFrames: [1, 2],
  frameCells: 10,
  maxGroups: 4,
  maxGroupN: 20,
  maxGroupTotal: 20,
  counterShapes: ['circle', 'square', 'star'],
} as const;
