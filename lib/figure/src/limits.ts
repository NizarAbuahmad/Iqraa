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
  /** Triangles: at most two per figure; a printed angle is a whole 1-179 (never 90, a right angle is its own mark); a printed side is a whole 1-`maxShapeLen`; 1-3 ticks or arcs. */
  maxTriangles: 2,
  maxTriangleAngle: 179,
  maxMarkCount: 3,
  /** Number lines: whole numbers up to this, ticks every one of these steps, at most this many intervals, points and jumps. */
  maxLineValue: 1000,
  /** The lowest a number line may start: the Grade 5-6 integers lessons, a line through zero. */
  minLineValue: -100,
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
  /** Hundred chart: the 10 x 10 board has 10 rows; a question blanks a handful of cells and shades a short run. */
  hundredRows: 10,
  hundredMaxHidden: 10,
  hundredMaxShaded: 20,
  /** Fact triangle: every corner is a whole number 0 to this (a Grade 3 product of two single digits is at most 81). */
  triangleMax: 100,
  /** Charts: a category name is 1-14 letters and single spaces (8 in a bar, whose column is about 40 px wide). */
  chartNameMax: 14,
  chartBarNameMax: 8,
  /** Bar charts: 2-6 columns (Arabic names need a column of at least 40 px at the 262 px minimum box), values 0-100. The axis always runs one step above the tallest column, so the scale never states the maximum: `chartMaxIntervals` is the axis's total (at most 10), and the tallest value is at most `chartMaxIntervals - 1` steps. */
  chartBarMin: 2,
  chartBarMax: 6,
  chartValueMax: 100,
  chartSteps: [1, 2, 5, 10, 20, 25, 50],
  chartMaxIntervals: 10,
  /** Picture graphs: 2-8 rows of 0-10 symbols, one symbol standing for 1, 2, 5 or 10, at most 40 symbols in all. */
  chartPictoMin: 2,
  chartPictoMax: 8,
  chartPictoN: 10,
  chartEach: [1, 2, 5, 10],
  chartPictoTotal: 40,
  chartSymbols: ['star', 'circle', 'square', 'cloud'],
  /** Dot plots: an axis of integers 0-100 with 2-13 values (a span of 1-12), 0-8 dots on a value, 1-40 dots in all. */
  chartDotAxisMax: 100,
  chartDotSpanMin: 1,
  chartDotSpanMax: 12,
  chartDotCount: 8,
  chartDotTotal: 40,
  /** Stem-and-leaf plots: 2-8 rows, stems 0-99, leaves 0-9 (at most 10 a row), 1-40 leaves in all. */
  chartStemMin: 2,
  chartStemMax: 8,
  chartStemValueMax: 99,
  chartLeafMax: 9,
  chartLeavesPerRow: 10,
  chartLeafTotal: 40,
  /** Tally charts: 2-6 rows (names of at most 8 letters), 0-25 tallies a row (five groups of five), 1-80 in all. */
  chartTallyMin: 2,
  chartTallyMax: 6,
  chartTallyNameMax: 8,
  chartTallyN: 25,
  chartTallyTotal: 80,
  /** Line graphs: 3-6 points (names of at most 8 letters); values and the scale follow the bar chart's (0-100, `chartSteps`, at most `chartMaxIntervals - 1` steps up to the tallest, so the axis adds one more), and they are not all equal. */
  chartLineMin: 3,
  chartLineMax: 6,
  chartLineNameMax: 8,
  /** Double bar graphs: 2-4 categories (names of at most 8 letters) of two columns, a legend of two distinct names of at most 10 letters; values and the scale follow the bar chart's. */
  chartDbarMin: 2,
  chartDbarMax: 4,
  chartDbarNameMax: 8,
  chartDbarSeriesMax: 10,
  /** Pie charts: 2-6 sectors (names of at most 10 letters), a share is a whole percent (1-99, summing to 100) or whole degrees (multiples of 5 in 5-355, summing to 360), at most one unknown, an optional printed total of 1-1000. */
  chartPieMin: 2,
  chartPieMax: 6,
  chartPieNameMax: 10,
  chartPiePercent: 100,
  chartPieDegrees: 360,
  chartPieDegreeStep: 5,
  chartPieTotalMax: 1000,
  /** Histograms: 2-8 classes starting at `from` (0-900) of `width` (1-100) and ending at or below 999; counts and the scale follow the bar chart's (0-100, `chartSteps`, at most `chartMaxIntervals - 1` steps up to the tallest). */
  chartHistMin: 2,
  chartHistMax: 8,
  chartHistFromMax: 900,
  chartHistWidthMax: 100,
  chartHistEnd: 1000,
  /** Cumulative frequency curves (G10): 3-8 classes of one width (1-100) from `from` (0-900), ending at or below 1000; cumulative values 0-200 on the scale (`chartSteps`, at most `chartMaxIntervals - 1` steps up to the total). */
  chartOgiveMin: 3,
  chartOgiveMax: 8,
  chartOgiveFromMax: 900,
  chartOgiveWidthMax: 100,
  chartOgiveEnd: 1000,
  chartOgiveValueMax: 200,
  /** Frequency-density histograms (G9, unequal classes): 3-6 classes between integer edges 0-1000, the widest at most 4 times the narrowest and not all equal; densities on the bar chart's scale (0-`chartValueMax`, `chartSteps`); the total frequency at most 999 (a larger key is spelled «1,200», which `readNumber` refuses). */
  chartDensityMin: 3,
  chartDensityMax: 6,
  chartDensityEnd: 1000,
  chartDensityWidthRatio: 4,
  chartDensityTotalMax: 999,
  /** Box plots: an axis of integers 0-200 labelled at every tick (1, 2, 5 or 10), at most 12 intervals; the five marks are multiples of the tick. */
  chartBoxAxisMax: 200,
  chartBoxTicks: [1, 2, 5, 10],
  chartBoxMaxIntervals: 12,
} as const;
