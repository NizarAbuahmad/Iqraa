import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildLessonDeck, usableTeaching } from '../lessonSlides.ts';
import { KB_LESSONS } from '../knowledgeBase.ts';
import type { LessonPlanOutput } from '../ai/AIService.ts';

const LESSON = { ...KB_LESSONS.find(l => l.id.startsWith('kbl-g1-')) ?? KB_LESSONS[0]!, keyConceptsAr: [], rulesAr: [], examplesAr: [] };
const PLAN = { title: 'خط الأعداد', duration: 45, objectives: ['هدف'], materials: [], introduction: 'ابدأ', mainActivity: 'اشرح', guidedPractice: 'حلّوا', independentPractice: 'حلّوا', closure: 'لخّص', assessment: 'قيّم', differentiation: 'ادعم', homework: 'واجب' } as unknown as LessonPlanOutput;

const LINE = { kind: 'number-line', from: 0, to: 20, step: 1, start: 5, jumps: [{ from: 5, by: 3 }] };
const GRAPH = { kind: 'function-graph', functions: [{ expr: 'x^2', label: 'f' }], x: [-2, 2] };
const CHART = { kind: 'chart', chartType: 'bar', categories: ['أ', 'ب'], values: [1, 2] };
const concept = (extra: Record<string, unknown>) => ({ title: 'القفز على خط الأعداد', points: ['نبدأ من 5', 'نقفز 3'], ...extra });
const teaching = (extra: Record<string, unknown>, example?: Record<string, unknown>) => ({
  concepts: [concept(extra)],
  ...(example ? { workedExample: { problem: 'ابدأ من 5 واقفز 3', steps: ['5 + 3'], answer: '8', ...example } } : {}),
});
const build = (t: unknown) => buildLessonDeck('خط الأعداد', true, { lesson: LESSON, plan: PLAN, teaching: t as never });
const conceptSlide = (deck: ReturnType<typeof build>) => deck.slides.find(s => s.title === 'القفز على خط الأعداد')!;

describe('explanation deck: a concept carries a figure', () => {
  it('a number line becomes a figure block', () => {
    const v = conceptSlide(build(teaching({ visual: LINE }))).visual;
    assert.equal(v?.kind, 'figure');
  });
  it('a figure the gate refuses is dropped and the points stay', () => {
    const slide = conceptSlide(build(teaching({ visual: { ...LINE, to: 400 } })));
    assert.equal(slide.visual, undefined);
    assert.ok(slide.content.includes('نبدأ من 5'));
  });
  it('a graph on a concept is a figure block too (the accepted side effect)', () => {
    assert.equal(conceptSlide(build(teaching({ visual: GRAPH }))).visual?.kind, 'figure');
  });
  it('a chart on the same concept keeps winning', () => {
    assert.equal(conceptSlide(build(teaching({ chart: CHART, visual: LINE }))).visual?.kind, 'chart');
  });
  it('a figure keeps a photo query off the slide', () => {
    const slide = conceptSlide(build(teaching({ visual: LINE, photo: 'number line' })));
    assert.equal(slide.mediaPrompt, undefined);
  });
});

describe('explanation deck: a worked example carries a figure', () => {
  const example = () => build(teaching({}, { visual: LINE })).slides.find(s => s.type === 'challenge')!;
  it('the example slide draws it', () => {
    assert.equal(example().visual?.kind, 'figure');
  });
  it('its figure is gated as a question: a triangle must hide a corner', () => {
    const tri = { kind: 'fact-triangle', top: 9, left: 4, right: 5, op: 'add' };
    assert.equal(usableTeaching(teaching({}, { visual: tri }) as never).workedExample?.visual, undefined);
    assert.ok(usableTeaching(teaching({}, { visual: { ...tri, hidden: 'top' } }) as never).workedExample?.visual);
  });
  it('a refused figure leaves the example', () => {
    const t = usableTeaching(teaching({}, { visual: { ...LINE, to: 400 } }) as never);
    assert.ok(t.workedExample && t.workedExample.visual === undefined);
  });
});
