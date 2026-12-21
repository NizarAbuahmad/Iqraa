/**
 * The built-in early drawings (number line, counters, hundred chart, fact triangle) on a slide, in the app:
 * the shared gate and its two roles, the lesson deck, a teacher's own deck, the printed deck and the student's
 * explanation cards. The server's half is `api-server/src/lib/__tests__/slideFigures.test.ts`.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolveFigure } from '@workspace/figure';
import { isRenderableVisual, usableSlideVisual, visualForSlide, visualToSvg, type VisualBlock } from '../deckVisuals.ts';
import { buildDeckSlidesHTML } from '../deckSlidesHtml.ts';
import { buildExplanationCards } from '../lessonExplanationCards.ts';
import { buildLessonDeck, usableTeaching } from '../lessonSlides.ts';
import { polishDeck } from '../promptSlidesPolish.ts';
import { KB_LESSONS } from '../knowledgeBase.ts';
import type { ActivitySlide, ClassroomActivity } from '../ai/AIService.ts';

const LINE = { kind: 'number-line', from: 0, to: 20, step: 1, labels: 'ends', points: [{ at: 6, show: 'given' }, { at: 11, show: 'unknown', letter: '?' }] };
const LINE_DONE = { kind: 'number-line', from: 0, to: 20, step: 1, labels: 'ends', points: [{ at: 6, show: 'given' }, { at: 11, show: 'given' }], jumps: [{ from: 6, to: 7 }, { from: 7, to: 8 }] };
const CHART = { kind: 'hundred-chart', startRow: 4, rows: 2, hidden: [46], shaded: [] };
const SHADED = { kind: 'hundred-chart', startRow: 0, rows: 3, hidden: [], shaded: [5, 10, 15, 20] };
const TRI = { kind: 'fact-triangle', top: 9, left: 4, right: 5, op: 'add', hidden: 'top' };
const COUNTERS = { kind: 'counters', mode: 'base-ten', tens: 3, ones: 4 };
const GRAPH = { kind: 'function-graph', functions: [{ expr: 'x^2' }], x: [-3, 3] };
const wrap = (figure: unknown) => ({ kind: 'figure', figure }) as unknown as VisualBlock;

describe('usableSlideVisual', () => {
  it('a slide that asks takes any of the four kinds, bare or wrapped, and returns the block the deck stores', () => {
    for (const raw of [LINE, CHART, TRI, COUNTERS]) {
      const block = usableSlideVisual(raw, true);
      assert.deepEqual(block, { kind: 'figure', figure: resolveFigure(raw) });
      assert.deepEqual(usableSlideVisual({ kind: 'figure', figure: raw }, true), block);
    }
  });
  it('a slide that teaches takes a complete drawing only', () => {
    for (const raw of [LINE, CHART, TRI]) assert.equal(usableSlideVisual(raw, false), null, JSON.stringify(raw));
    for (const raw of [LINE_DONE, SHADED, COUNTERS]) assert.ok(usableSlideVisual(raw, false), JSON.stringify(raw));
  });
  it('refuses a figure the gate refuses, a kind a slide does not draw, and junk', () => {
    for (const asks of [true, false]) {
      for (const raw of [{ ...TRI, top: 10 }, GRAPH, null, undefined, 'x', 3, [], { kind: 'figure' }]) assert.equal(usableSlideVisual(raw, asks), null);
    }
  });
});

describe('visualForSlide re-gates a figure with its slide\'s role', () => {
  it('draws a figure on a slide of the role that may carry it', () => {
    assert.ok(isRenderableVisual(wrap(COUNTERS)));
    assert.equal(visualForSlide({ type: 'intro', visual: wrap(COUNTERS) })?.kind, 'figure');
    assert.equal(visualForSlide({ type: 'question', visual: wrap(TRI) })?.kind, 'figure');
    assert.equal(visualForSlide({ type: 'challenge', visual: wrap(LINE) })?.kind, 'figure');
  });
  it('draws nothing for a drawing with something to find on a slide that teaches, or for a figure the gate would refuse now', () => {
    assert.equal(visualForSlide({ type: 'intro', visual: wrap(TRI) }), null);
    assert.equal(visualForSlide({ type: 'summary', visual: wrap(LINE) }), null);
    assert.equal(visualForSlide({ type: 'question', visual: wrap({ ...TRI, top: 99 }) }), null);
    assert.equal(visualForSlide({ type: 'question', visual: { kind: 'figure', figure: null } as unknown as VisualBlock }), null);
  });
});

describe('visualToSvg draws a figure', () => {
  it('as an svg that says what it is, in either language, and leaves a chart and a plot alone', () => {
    const block = usableSlideVisual(LINE, true)!;
    const ar = visualToSvg(block, 640, 320, 'ar');
    const en = visualToSvg(block, 640, 320, 'en');
    assert.match(ar, /^<svg[^>]*role="img"/);
    assert.notEqual(ar, en);
    assert.equal(visualToSvg(block, 640, 320), ar);
    assert.equal(visualToSvg(block), visualToSvg(block, 640, 340, 'ar'));
    const chart: VisualBlock = { kind: 'chart', chartType: 'bar', categories: ['أ', 'ب'], values: [1, 2] };
    assert.match(visualToSvg(chart), /<svg/);
  });
});

const LESSON = KB_LESSONS[0]!;
const slide = (over: Partial<ActivitySlide> = {}): ActivitySlide => ({
  slideNumber: 1, type: 'intro', title: 'عنوان', content: '• سطر أول\n• سطر ثانٍ', durationSeconds: 0, ...over,
});
const deckOf = (slides: ActivitySlide[]): ClassroomActivity => ({
  activityName: 'عرض', activityType: 'prompt-slides', grade: 'الأول', subject: 'الرياضيات',
  lesson: 'الجمع', duration: 30, difficulty: 'standard', groupType: 'whole-class',
  learningObjective: 'هدف', materials: [], teacherPreparation: '', slides,
  teacherNotes: [], answerKey: [], printables: [], assessment: '', extensionChallenge: '',
});
const padding = (n: number) => Array.from({ length: n }, (_, i) => slide({ title: `حشو ${i + 1}` }));

describe('the lesson deck', () => {
  const teaching = {
    concepts: [
      { title: 'نعدّ على الخط', points: ['نبدأ من ٦ ونقفز'], visual: LINE_DONE },
      { title: 'خانة فارغة', points: ['نبحث عن العدد'], visual: CHART },
      { title: 'الرسم البياني', points: ['المنحنى'], visual: GRAPH },
    ],
    workedExample: { problem: 'ما العدد الناقص في المثلث؟', steps: ['٤ + ٥', '٩'], answer: '٩', visual: TRI },
  };
  it('a concept keeps a complete drawing as a figure block and refuses one with something left to find', () => {
    const t = usableTeaching(teaching);
    assert.deepEqual(t.concepts[0]!.extras.visual, { kind: 'figure', figure: resolveFigure(LINE_DONE) });
    assert.equal(t.concepts[1]!.extras.visual, undefined);
    assert.equal(t.concepts[1]!.title, 'خانة فارغة');
    // A graph keeps its old home, the student's cards; a deck never drew one.
    assert.equal(t.concepts[2]!.extras.visual, undefined);
  });
  it('a worked example keeps the drawing as a question and the challenge slide carries it', () => {
    const t = usableTeaching(teaching);
    assert.deepEqual(t.workedExample?.visual, { kind: 'figure', figure: resolveFigure(TRI) });
    const deck = buildLessonDeck('الجمع', true, { lesson: { ...LESSON, keyConceptsAr: [], rulesAr: [], examplesAr: [] }, teaching });
    const example = deck.slides.find(s => s.type === 'challenge' && s.content === teaching.workedExample.problem)!;
    assert.ok(example, 'the example slide');
    assert.equal(example.visual?.kind, 'figure');
    const concept = deck.slides.find(s => s.title === 'نعدّ على الخط')!;
    assert.equal(concept.visual?.kind, 'figure');
    assert.equal(deck.slides.find(s => s.title === 'خانة فارغة')!.visual, undefined);
  });
  it('an explanation with no drawings builds the deck it always did', () => {
    const plain = { ...teaching, concepts: teaching.concepts.map(({ visual: _v, ...c }) => c), workedExample: { ...teaching.workedExample, visual: undefined } };
    const t = usableTeaching(plain);
    assert.ok(t.concepts.every(c => !('visual' in c.extras)));
    assert.equal(t.workedExample?.visual, undefined);
  });
});

describe('polishDeck keeps a gated figure', () => {
  const FIG = (raw: unknown) => ({ kind: 'figure', figure: resolveFigure(raw) }) as unknown as VisualBlock;
  it('on a slide that asks, whatever its key; on a slide that teaches only when complete', () => {
    const out = polishDeck(deckOf([
      slide(),
      slide({ type: 'question', title: 'سؤال', content: 'ما العدد الناقص؟', options: ['٩', '٨'], correctIndex: 0, visual: FIG(TRI) }),
      slide({ type: 'challenge', title: 'تحدٍّ', content: 'أكمل', answer: '٤٦', visual: FIG(CHART) }),
      slide({ title: 'شرح', visual: FIG(COUNTERS) }),
      slide({ title: 'شرح ٢', visual: FIG(TRI) }),
      ...padding(3),
    ]));
    assert.equal(out.slides[1]!.visual?.kind, 'figure');
    assert.equal(out.slides[2]!.visual?.kind, 'figure');
    assert.equal(out.slides[3]!.visual?.kind, 'figure');
    assert.equal('visual' in out.slides[4]!, false);
    assert.equal(out.slides[4]!.title, 'شرح ٢');
  });
  it('drops one under a layout, strips visualOnReveal and the photo, and re-gates a bare or broken one', () => {
    const out = polishDeck(deckOf([
      slide(),
      slide({ layout: 'statement', content: 'جملة واحدة قصيرة', visual: FIG(COUNTERS) }),
      slide({ title: 'أ', visual: FIG(COUNTERS), visualOnReveal: true, mediaPrompt: 'ten frame' }),
      slide({ title: 'ب', visual: COUNTERS as unknown as VisualBlock }),
      slide({ title: 'ج', visual: { kind: 'figure', figure: { kind: 'counters', mode: 'base-ten', tens: 99, ones: 0 } } as unknown as VisualBlock }),
      ...padding(3),
    ]));
    assert.equal('visual' in out.slides[1]!, false);
    assert.equal(out.slides[2]!.visual?.kind, 'figure');
    assert.equal('visualOnReveal' in out.slides[2]!, false);
    assert.equal('mediaPrompt' in out.slides[2]!, false);
    assert.equal('visual' in out.slides[3]!, false);
    assert.equal('visual' in out.slides[4]!, false);
  });
});

describe('the printed deck', () => {
  const markup = (html: string) => html.slice(html.lastIndexOf('</style>'));
  it('draws a slide\'s figure inline, in the deck\'s language, on a question and on an explanation', () => {
    const slides = [
      slide({ title: 'عنوان العرض' }),
      slide({ type: 'question', title: 'سؤال', content: 'ما العدد الناقص؟', options: ['٩', '٨'], correctIndex: 0, visual: wrap(TRI) }),
      slide({ title: 'شرح', content: 'نعدّ', visual: wrap(COUNTERS) }),
    ];
    const ar = markup(buildDeckSlidesHTML(deckOf(slides), true));
    const en = markup(buildDeckSlidesHTML(deckOf(slides), false));
    // Three: the question is printed twice, its ask page and its answer page
    // (`exportPages`), and the figure is part of the question on both.
    assert.equal(ar.split('class="deck-plot"').length - 1, 3);
    assert.equal(en.split('class="deck-plot"').length - 1, 3);
    assert.notEqual(ar, en);
  });
});

describe('the student\'s explanation cards', () => {
  const explanation = {
    concepts: [
      { title: 'تامّ', points: ['نقفز'], visual: LINE_DONE },
      { title: 'يسأل', points: ['نبحث'], visual: TRI },
      { title: 'بياني', points: ['منحنى'], visual: GRAPH },
    ],
    workedExample: { problem: 'ما الناقص؟', steps: ['٤ + ٥'], answer: '٩', visual: TRI },
  };
  it('a concept draws a complete drawing and a graph, never one with something left to find; the example draws any', () => {
    const cards = buildExplanationCards(explanation);
    const concept = (i: number) => cards.filter(c => c.kind === 'concept')[i]!;
    assert.ok('visual' in concept(0));
    assert.equal('visual' in concept(1), false);
    assert.equal(concept(1).kind === 'concept' && concept(1).title, 'يسأل');
    assert.ok('visual' in concept(2));
    const example = cards.find(c => c.kind === 'example')!;
    assert.ok('visual' in example);
  });
});
