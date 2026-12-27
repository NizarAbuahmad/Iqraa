/**
 * The art room's activities (docs/superpowers/specs/2026-12-20-art-room-slice-1-design.md): Grades 1–3, the design-element
 * lessons of unit 1. Every activity names its lesson by knowledge-base id, never by title, and stores NO answer: a
 * pick-figure's answer is the one choice its ask matches (`answerIndex`), a colour-mix's is `mix(a, b)`, a sort's is
 * `binOf` for each item. `__tests__/art.test.ts` checks each has exactly one right answer.
 *
 * These are hand-written from what each lesson teaches. A key here means "consistent with the figure", not "checked
 * against the book's own exercises".
 */
import type { ColourName, Tone } from './colours.ts';
import type { Figure, Orientation, ShapeName, Size, StrokeStyle, Token } from './figure.ts';
import { POLYS } from './figure.ts';
import type { Ask, SortRule } from './rules.ts';

type Base = {
  /** Never reused: progress is stored under it. `g<grade>-l<lesson>-<kind>-<n>`. */
  id: string;
  lessonId: string;
};
export type PickFigureActivity = Base & { kind: 'pick-figure'; ask: Ask; choices: readonly Figure[] };
export type ColourMixActivity = Base & { kind: 'colour-mix'; a: ColourName; b: ColourName; choices: readonly ColourName[] };
export type SortActivity = Base & { kind: 'sort'; rule: SortRule; items: readonly Figure[] };
export type ArtActivity = PickFigureActivity | ColourMixActivity | SortActivity;
export type ArtActivityKind = ArtActivity['kind'];

type Grade = 1 | 2 | 3;
const L = (g: Grade, n: number) => `kbl-g${g}-arts-s1-nccd-u1_l${n}`;

const line = (style: StrokeStyle, orientation: Orientation = 'horizontal', weight: 1 | 2 | 3 = 2): Figure => ({ kind: 'stroke', style, weight, orientation });
const shp = (shape: ShapeName, colour: ColourName, size: Size = 2): Figure => ({ kind: 'shape', token: { shape, size, colour } });
const sw = (colour: ColourName, tone: Tone = 2): Figure => ({ kind: 'swatch', colour, tone });
const poly = (name: keyof typeof POLYS, colour: ColourName = 'blue'): Figure => ({ kind: 'poly', points: POLYS[name], colour });
const scene = (shape: ShapeName, colour: ColourName, size: Size, y: number): Figure => ({ kind: 'scene', token: { shape, size, colour }, y });
const ramp = (colour: ColourName, ...tones: Tone[]): Figure => ({ kind: 'ramp', colour, tones });
const tk = (shape: ShapeName, size: Size, colour: ColourName): Token => ({ shape, size, colour });
const row = (...tokens: Token[]): Figure => ({ kind: 'row', tokens });

const pick = (g: Grade, n: number, i: number, ask: Ask, ...choices: Figure[]): PickFigureActivity =>
  ({ kind: 'pick-figure', id: `g${g}-l${n}-pick-${i}`, lessonId: L(g, n), ask, choices });
const mixing = (g: Grade, n: number, i: number, a: ColourName, b: ColourName, ...choices: ColourName[]): ColourMixActivity =>
  ({ kind: 'colour-mix', id: `g${g}-l${n}-mix-${i}`, lessonId: L(g, n), a, b, choices });
const sorting = (g: Grade, n: number, i: number, rule: SortRule, ...items: Figure[]): SortActivity =>
  ({ kind: 'sort', id: `g${g}-l${n}-sort-${i}`, lessonId: L(g, n), rule, items });

// Rows for the repetition lessons. Size 2 throughout so only the pattern differs.
const c = tk('circle', 2, 'red');
const s = tk('square', 2, 'blue');
const t = tk('triangle', 2, 'green');
// Rows for «الإيقاع في الحجم والشكل»: one circle in three sizes.
const B = tk('circle', 3, 'blue');
const M = tk('circle', 2, 'blue');
const S1 = tk('circle', 1, 'blue');

const HORIZONTAL: Ask = { type: 'orientation', orientation: 'horizontal' };
const VERTICAL: Ask = { type: 'orientation', orientation: 'vertical' };
const NEAR: Ask = { type: 'distance', value: 'near' };
const FAR: Ask = { type: 'distance', value: 'far' };
const SYMMETRIC: Ask = { type: 'symmetric', value: true };
const NOT_SYMMETRIC: Ask = { type: 'symmetric', value: false };
const REPEATS: Ask = { type: 'repeats', value: true };
const NO_REPEAT: Ask = { type: 'repeats', value: false };
const DARKEST: Ask = { type: 'tone', which: 'darkest' };
const LIGHTEST: Ask = { type: 'tone', which: 'lightest' };
const GRADATION: Ask = { type: 'gradation' };
const ODD: Ask = { type: 'odd' };
const colourAsk = (colour: ColourName): Ask => ({ type: 'colour', colour });
const shapeAsk = (shape: ShapeName): Ask => ({ type: 'shape', shape });
const styleAsk = (style: StrokeStyle): Ask => ({ type: 'stroke-style', style });

/** In the order a student meets them: grade, then lesson. Five activities per lesson. */
export const ART_ACTIVITIES: readonly ArtActivity[] = [
  // Grade 1 — «الخَطُّ الأُفُقِيُّ وَالخَطُّ العَمودِيُّ»
  pick(1, 1, 1, HORIZONTAL, line('straight', 'vertical'), line('straight', 'horizontal')),
  pick(1, 1, 2, VERTICAL, line('straight', 'vertical'), line('straight', 'horizontal')),
  pick(1, 1, 3, HORIZONTAL, line('straight', 'horizontal', 3), line('straight', 'vertical', 1)),
  pick(1, 1, 4, VERTICAL, line('straight', 'horizontal', 1), line('straight', 'horizontal', 3), line('straight', 'vertical', 2)),
  pick(1, 1, 5, HORIZONTAL, line('straight', 'vertical', 3), line('straight', 'vertical', 1), line('straight', 'horizontal', 2)),
  // «الأَشْكالُ»
  pick(1, 2, 1, shapeAsk('circle'), shp('square', 'blue'), shp('circle', 'red'), shp('triangle', 'yellow')),
  pick(1, 2, 2, shapeAsk('square'), shp('circle', 'green'), shp('triangle', 'red'), shp('square', 'yellow')),
  pick(1, 2, 3, shapeAsk('triangle'), shp('triangle', 'blue'), shp('rectangle', 'orange'), shp('circle', 'purple')),
  pick(1, 2, 4, shapeAsk('rectangle'), shp('square', 'red'), shp('triangle', 'green'), shp('rectangle', 'blue')),
  pick(1, 2, 5, shapeAsk('circle'), shp('rectangle', 'yellow'), shp('circle', 'blue'), shp('triangle', 'red')),
  // «القَريبُ وَالبَعيدُ»
  pick(1, 3, 1, NEAR, scene('circle', 'red', 1, 0.25), scene('circle', 'red', 3, 0.85)),
  pick(1, 3, 2, FAR, scene('square', 'blue', 3, 0.8), scene('square', 'blue', 1, 0.3)),
  pick(1, 3, 3, NEAR, scene('triangle', 'green', 3, 0.8), scene('triangle', 'green', 1, 0.3)),
  pick(1, 3, 4, FAR, scene('circle', 'yellow', 1, 0.3), scene('circle', 'yellow', 3, 0.85)),
  pick(1, 3, 5, NEAR, scene('square', 'purple', 1, 0.2), scene('square', 'purple', 3, 0.75)),
  // «الأَلْوانُ الأَساسِيَّةُ»: only the three primaries are named
  pick(1, 4, 1, colourAsk('red'), sw('green'), sw('red'), sw('purple')),
  pick(1, 4, 2, colourAsk('yellow'), sw('yellow'), sw('orange'), sw('blue')),
  pick(1, 4, 3, colourAsk('blue'), shp('circle', 'purple'), shp('circle', 'green'), shp('circle', 'blue')),
  pick(1, 4, 4, colourAsk('blue'), poly('house', 'red'), poly('house', 'blue'), poly('house', 'yellow')),
  pick(1, 4, 5, colourAsk('yellow'), shp('circle', 'blue'), shp('circle', 'red'), shp('circle', 'yellow')),
  // «الغامِقُ وَالفاتِحُ»
  pick(1, 6, 1, DARKEST, sw('blue', 0), sw('blue', 4)),
  pick(1, 6, 2, LIGHTEST, sw('red', 4), sw('red', 0)),
  pick(1, 6, 3, DARKEST, sw('green', 0), sw('green', 2), sw('green', 4)),
  pick(1, 6, 4, LIGHTEST, sw('purple', 4), sw('purple', 0), sw('purple', 2)),
  pick(1, 6, 5, DARKEST, sw('yellow', 4), sw('yellow', 2), sw('yellow', 0)),
  // «التَّشابُهُ وَالِاخْتِلافُ»: three alike, one different
  pick(1, 7, 1, ODD, shp('circle', 'red'), shp('circle', 'red'), shp('circle', 'blue'), shp('circle', 'red')),
  pick(1, 7, 2, ODD, shp('square', 'green'), shp('square', 'green'), shp('square', 'green'), shp('triangle', 'green')),
  pick(1, 7, 3, ODD, shp('circle', 'blue', 2), shp('circle', 'blue', 3), shp('circle', 'blue', 2)),
  pick(1, 7, 4, ODD, shp('triangle', 'red'), shp('rectangle', 'red'), shp('rectangle', 'red'), shp('rectangle', 'red')),
  pick(1, 7, 5, ODD, shp('square', 'yellow'), shp('square', 'yellow'), shp('square', 'purple')),

  // Grade 2 — «الخَطُّ المُنْحَني وَالخَطُّ المُتَعَرِّجُ»
  pick(2, 1, 1, styleAsk('curved'), line('zigzag'), line('curved'), line('straight')),
  pick(2, 1, 2, styleAsk('zigzag'), line('curved'), line('straight'), line('zigzag')),
  pick(2, 1, 3, styleAsk('curved'), line('curved', 'vertical'), line('zigzag', 'vertical')),
  pick(2, 1, 4, styleAsk('zigzag'), line('zigzag', 'horizontal', 3), line('curved', 'horizontal', 3), line('straight', 'horizontal', 3)),
  pick(2, 1, 5, styleAsk('curved'), line('zigzag', 'horizontal', 1), line('straight', 'horizontal', 1), line('curved', 'horizontal', 1)),
  // «الأَشْكالُ المُتَماثِلَةُ»
  pick(2, 2, 1, SYMMETRIC, poly('lopsidedHouse'), poly('house')),
  pick(2, 2, 2, NOT_SYMMETRIC, poly('house', 'red'), poly('arrow', 'red'), poly('flag', 'red')),
  pick(2, 2, 3, SYMMETRIC, poly('stairs', 'green'), poly('tree', 'green'), poly('slantedArrow', 'green')),
  pick(2, 2, 4, NOT_SYMMETRIC, poly('diamond', 'purple'), poly('slantedArrow', 'purple'), poly('tree', 'purple')),
  pick(2, 2, 5, SYMMETRIC, poly('flag', 'orange'), poly('stairs', 'orange'), poly('arrow', 'orange')),
  // «القَريبُ وَالبَعيدُ»
  pick(2, 3, 1, NEAR, scene('circle', 'blue', 3, 0.8), scene('circle', 'blue', 1, 0.3)),
  pick(2, 3, 2, FAR, scene('square', 'red', 3, 0.85), scene('square', 'red', 1, 0.25)),
  pick(2, 3, 3, NEAR, scene('triangle', 'yellow', 1, 0.3), scene('triangle', 'yellow', 3, 0.8)),
  pick(2, 3, 4, FAR, scene('circle', 'green', 1, 0.2), scene('circle', 'green', 3, 0.7)),
  pick(2, 3, 5, NEAR, scene('square', 'orange', 3, 0.75), scene('square', 'orange', 1, 0.35)),
  // «الأَلْوانُ الثّانَوِيَّةُ»
  mixing(2, 4, 1, 'red', 'yellow', 'green', 'orange', 'purple'),
  mixing(2, 4, 2, 'blue', 'yellow', 'green', 'orange', 'purple'),
  mixing(2, 4, 3, 'red', 'blue', 'orange', 'green', 'purple'),
  mixing(2, 4, 4, 'yellow', 'red', 'purple', 'orange', 'green'),
  sorting(2, 4, 5, { type: 'primary-secondary' }, sw('orange'), sw('yellow'), sw('purple'), sw('red'), sw('green'), sw('blue')),
  // «التَّدَرُّجُ اللَّوْنِيُّ»
  pick(2, 5, 1, GRADATION, ramp('blue', 0, 1, 2, 3), ramp('blue', 0, 3, 1, 2), ramp('blue', 2, 0, 3, 1)),
  pick(2, 5, 2, GRADATION, ramp('red', 1, 3, 0, 2), ramp('red', 3, 2, 1, 0), ramp('red', 0, 2, 1, 3)),
  pick(2, 5, 3, GRADATION, ramp('green', 0, 2, 1, 3), ramp('green', 3, 0, 2, 1), ramp('green', 0, 1, 2, 3)),
  pick(2, 5, 4, GRADATION, ramp('purple', 3, 2, 1, 0), ramp('purple', 1, 3, 2, 0), ramp('purple', 0, 3, 2, 1)),
  pick(2, 5, 5, GRADATION, ramp('orange', 3, 0, 1, 2), ramp('orange', 1, 2, 0, 3), ramp('orange', 0, 1, 2, 3)),
  // «التَّكْرارُ»
  pick(2, 6, 1, REPEATS, row(c, s, t, c, t, s), row(c, s, c, s, c, s)),
  pick(2, 6, 2, NO_REPEAT, row(c, s, c, s, c, s), row(s, t, s, t, s, t), row(c, t, s, s, t, c)),
  pick(2, 6, 3, REPEATS, row(c, c, s, t, t, c), row(c, c, s, c, c, s), row(s, t, t, c, s, t)),
  pick(2, 6, 4, NO_REPEAT, row(t, s, t, s, t, s), row(t, s, s, c, t, t), row(t, c, t, c, t, c)),
  pick(2, 6, 5, REPEATS, row(s, t, s, c, c, t), row(s, t, c, s, t, c), row(c, s, t, t, s, c)),
  // «الإيقاعُ في الحَجْمِ وَالشَّكْلِ»
  pick(2, 7, 1, REPEATS, row(B, S1, B, S1, B, S1), row(B, S1, M, B, M, S1)),
  pick(2, 7, 2, NO_REPEAT, row(B, M, S1, B, M, S1), row(S1, B, S1, B, S1, B), row(B, B, S1, M, M, B)),
  pick(2, 7, 3, REPEATS, row(S1, M, B, S1, M, B), row(S1, M, S1, B, B, M), row(B, S1, S1, M, B, B)),
  pick(2, 7, 4, NO_REPEAT, row(B, S1, B, S1, B, S1), row(M, B, B, S1, M, M), row(S1, B, S1, B, S1, B)),
  pick(2, 7, 5, REPEATS, row(B, B, M, B, B, M), row(B, M, M, S1, B, B), row(S1, S1, B, M, S1, B)),

  // Grade 3 — «الخُطوطُ السَّميكَةُ وَالرَّفيعَةُ وَالمُنْقَطَةُ»
  pick(3, 1, 1, { type: 'weight', weight: 'thick' }, line('straight', 'horizontal', 1), line('straight', 'horizontal', 3)),
  pick(3, 1, 2, { type: 'weight', weight: 'thin' }, line('straight', 'horizontal', 3), line('straight', 'horizontal', 2), line('straight', 'horizontal', 1)),
  pick(3, 1, 3, styleAsk('dotted'), line('straight'), line('dotted'), line('curved')),
  pick(3, 1, 4, { type: 'weight', weight: 'thin' }, line('curved', 'horizontal', 1), line('curved', 'horizontal', 3)),
  pick(3, 1, 5, styleAsk('dotted'), line('zigzag'), line('straight'), line('dotted')),
  // «الأَشْكالُ المُتَماثِلَةُ وَغَيْرُ المُتَماثِلَةِ»
  pick(3, 2, 1, NOT_SYMMETRIC, poly('tree', 'green'), poly('diamond', 'green'), poly('stairs', 'green')),
  pick(3, 2, 2, SYMMETRIC, poly('flag', 'red'), poly('diamond', 'red'), poly('stairs', 'red')),
  pick(3, 2, 3, NOT_SYMMETRIC, poly('house', 'purple'), poly('lopsidedHouse', 'purple')),
  pick(3, 2, 4, SYMMETRIC, poly('lopsidedHouse', 'orange'), poly('stairs', 'orange'), poly('house', 'orange')),
  pick(3, 2, 5, NOT_SYMMETRIC, poly('arrow', 'blue'), poly('slantedArrow', 'blue'), poly('diamond', 'blue')),
  // «الحَجْمُ وَالعُمْقُ»
  pick(3, 3, 1, FAR, scene('triangle', 'red', 3, 0.85), scene('triangle', 'red', 1, 0.2)),
  pick(3, 3, 2, NEAR, scene('circle', 'purple', 1, 0.3), scene('circle', 'purple', 3, 0.9)),
  pick(3, 3, 3, FAR, scene('square', 'green', 1, 0.3), scene('square', 'green', 3, 0.8)),
  pick(3, 3, 4, NEAR, scene('triangle', 'blue', 3, 0.75), scene('triangle', 'blue', 1, 0.25)),
  pick(3, 3, 5, FAR, scene('circle', 'orange', 3, 0.8), scene('circle', 'orange', 1, 0.35)),
  // «الأَلْوانُ الدّافِئَةُ وَالباردَةُ»
  sorting(3, 5, 1, { type: 'temperature' }, sw('red'), sw('blue'), sw('orange'), sw('green')),
  sorting(3, 5, 2, { type: 'temperature' }, sw('yellow'), sw('purple'), sw('green'), sw('red')),
  sorting(3, 5, 3, { type: 'temperature' }, sw('blue'), sw('orange'), sw('purple'), sw('yellow')),
  sorting(3, 5, 4, { type: 'temperature' }, sw('green'), sw('red'), sw('yellow'), sw('blue')),
  sorting(3, 5, 5, { type: 'temperature' }, sw('orange'), sw('purple'), sw('red'), sw('green')),
  // «دَرَجاتُ اللَّوْنِ»
  pick(3, 6, 1, DARKEST, sw('blue', 1), sw('blue', 3), sw('blue', 0)),
  pick(3, 6, 2, LIGHTEST, sw('green', 3), sw('green', 1), sw('green', 2), sw('green', 4)),
  pick(3, 6, 3, DARKEST, sw('red', 0), sw('red', 2), sw('red', 4), sw('red', 1)),
  pick(3, 6, 4, LIGHTEST, sw('purple', 4), sw('purple', 2), sw('purple', 1)),
  pick(3, 6, 5, DARKEST, sw('orange', 0), sw('orange', 2), sw('orange', 3), sw('orange', 1)),
];

export const activitiesForLesson = (lessonId: string): ArtActivity[] => ART_ACTIVITIES.filter(a => a.lessonId === lessonId);
export const activityById = (id: string): ArtActivity | undefined => ART_ACTIVITIES.find(a => a.id === id);

export type ArtLesson = { lessonId: string; gradeId: 'grade-1' | 'grade-2' | 'grade-3'; activityIds: string[] };

/** The lessons that have activities, in book order, each with its activity ids. */
export const ART_LESSONS: readonly ArtLesson[] = (() => {
  const order: string[] = [];
  for (const a of ART_ACTIVITIES) if (!order.includes(a.lessonId)) order.push(a.lessonId);
  return order.map(lessonId => ({
    lessonId,
    gradeId: lessonId.startsWith('kbl-g1-') ? 'grade-1' : lessonId.startsWith('kbl-g2-') ? 'grade-2' : 'grade-3',
    activityIds: ART_ACTIVITIES.filter(a => a.lessonId === lessonId).map(a => a.id),
  }));
})();
