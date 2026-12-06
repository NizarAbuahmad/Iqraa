/**
 * «العلاقات بين الزوايا» (Grade 7) through the REAL take path: a figure drawn by `anglesFigureDraft`
 * must still be on the question a worksheet or quiz receives, for every question type, in both
 * languages, and its key must be the one the figure holds. `visualPlumbing.test.ts` proves the
 * forwarding with a hand-made item; this proves it with the generator that actually draws one.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { arcSpan, figureAnswerAgrees, parseLinear, resolveFigure, type AnglesFigure } from '@workspace/figure';
import { takeConcreteMath, takeElementaryMath, type KBLesson, type PracticeWQ, type QType } from '../index.ts';

const LESSON = 'العلاقات بين الزوايا';
const TIERS = ['easy', 'medium', 'hard'] as const;
const TYPES: QType[] = ['multiple_choice', 'true_false', 'fill_blank', 'short_answer', 'word_problem'];
const DRAWS = 300;

/** The key a figure holds, recomputed here from the drawing alone: the unknown arc's span, or the x both expressions solve to. */
function figureKey(fig: AnglesFigure): string {
  const degs = fig.rays.map(r => r.deg);
  const unknown = fig.arcs.find(a => a.unknown !== undefined);
  if (unknown) return `${arcSpan(degs, unknown)}°`;
  const a = fig.arcs.find(x => x.expr !== undefined)!;
  const lin = parseLinear(a.expr!)!;
  return String((arcSpan(degs, a) - lin.b) / lin.a);
}

function draws(type: QType, lang: 'ar' | 'en', kb: KBLesson | null = null): PracticeWQ[] {
  const out: PracticeWQ[] = [];
  for (let i = 0; i < DRAWS; i++) {
    const topic = kb ? 'درس الزوايا' : LESSON;
    const r = takeElementaryMath(type, topic, kb, 7, TIERS[i % 3]!, lang, 1, new Set(), { figures: true });
    assert.ok(r, `${type}/${lang}: the lesson must be served`);
    out.push(r);
  }
  return out;
}

function check(type: QType, lang: 'ar' | 'en', r: PracticeWQ) {
  const fig = r.visual as AnglesFigure;
  const where = `${type}/${lang}: ${r.text}`;
  assert.deepEqual(resolveFigure(fig), fig, where);
  assert.ok(!('check' in r) && !('verified' in r), `a computed question is never verified: ${where}`);
  const key = figureKey(fig);
  if (type === 'true_false') {
    // «الإجابة المقترحة: N» is the claim; the key says whether N is the figure's value.
    const proposed = r.text.match(/(?:الإجابة المقترحة|Proposed answer): (\S+)/)?.[1];
    assert.ok(proposed, where);
    const isTrue = r.answer === (lang === 'ar' ? 'صح' : 'True');
    assert.equal(isTrue, proposed === key, `the true/false key disagrees with the figure: ${where}`);
    // The only numbers in the stem are the proposed answer's; the figure's givens are not printed.
    assert.deepEqual(r.text.match(/\d+/g), proposed.match(/\d+/g), where);
  } else {
    assert.equal(r.answer, key, where);
    assert.equal(figureAnswerAgrees(fig, r.answer), true, where);
    assert.doesNotMatch(r.text, /\d/, `the stem prints no number (givens live in the figure): ${where}`);
    if (type === 'multiple_choice') {
      assert.ok(r.options?.includes(r.answer) && r.options.length === 4, where);
      assert.equal(new Set(r.options).size, 4, where);
    }
  }
}

describe('«العلاقات بين الزوايا» grade 7, through takeElementaryMath with figures on', () => {
  for (const lang of ['ar', 'en'] as const) {
    for (const type of TYPES) {
      it(`${type} (${lang}): a good share carries a figure that passes the gate and matches its key`, () => {
        const got = draws(type, lang);
        const figs = got.filter(r => r.visual);
        assert.ok(figs.length > DRAWS * 0.25, `${type}/${lang}: only ${figs.length}/${DRAWS} carry a figure`);
        for (const r of figs) check(type, lang, r);
        // A question with no figure still has none, and still reads as before.
        for (const r of got.filter(r => !r.visual)) assert.ok(!('visual' in r), r.text);
      });
    }
  }

  it('a lesson reached through its KB title (topic is something else) carries the figure too', () => {
    const kb: KBLesson = { id: 'g7-angles', titleAr: LESSON, titleEn: 'Angle Relationships', objectives: [], keyConceptsAr: [], keyConceptsEn: [] };
    const figs = draws('multiple_choice', 'ar', kb).filter(r => r.visual);
    assert.ok(figs.length > DRAWS * 0.25, String(figs.length));
    for (const r of figs) check('multiple_choice', 'ar', r);
  });

  it('every figure kind the generator draws reaches a question', () => {
    const shapes = new Set(draws('multiple_choice', 'ar').filter(r => r.visual).map(r => {
      const f = r.visual as AnglesFigure;
      return `${f.rays.length}${f.arcs.some(a => a.right) ? 'r' : ''}${f.arcs.some(a => a.expr !== undefined) ? 'x' : ''}`;
    }));
    // line, right angle, crossing lines, and the two «x» kinds
    for (const s of ['3', '3r', '4', '3x', '4x']) assert.ok(shapes.has(s), `no ${s}: ${[...shapes]}`);
  });

  it('the Grade 10 bank path does not serve this lesson, so no figure can arrive by another route unforwarded', () => {
    assert.equal(takeConcreteMath('multiple_choice', LESSON, null, 'easy', 'ar', 1, new Set(), true, { figures: true }), null);
  });
});

describe('«العلاقات بين الزوايا» grade 7: figures are opt-in', () => {
  // Most callers rebuild a question from text/options/answer and drop `visual`; a stem that says
  // «في الشكل المجاور» with no figure is unanswerable. Until a caller asks for figures, it gets none.
  for (const lang of ['ar', 'en'] as const) {
    for (const type of TYPES) {
      it(`${type} (${lang}): with no options argument no result carries a figure or points at one`, () => {
        for (let i = 0; i < DRAWS; i++) {
          const r = takeElementaryMath(type, LESSON, null, 7, TIERS[i % 3]!, lang, 1, new Set());
          assert.ok(r, 'served');
          assert.ok(!('visual' in r), `visual on a default draw: ${r.text}`);
          assert.doesNotMatch(r.text, /الشكل المجاور|in the figure/i, r.text);
        }
      });
    }
  }
});
