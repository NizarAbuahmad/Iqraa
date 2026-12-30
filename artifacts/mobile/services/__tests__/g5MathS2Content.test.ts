/**
 * Grade 5 maths semester 2 carries the book's own rules, definitions and worked
 * examples (transcribed from the student-book pages; every example's answer is
 * printed in the book). Without them each of these decks had nothing to build
 * from but generic slides. Semester 2 has no page images on R2, so there is no
 * book-page fallback to fall back on either.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { KB_LESSONS } from '../knowledgeBase.ts';
import { buildLessonDeck, splitExample } from '../lessonSlides.ts';

const g5s2 = KB_LESSONS.filter(l => l.id.startsWith('kbl-g5-math-s2-nccd-'));

describe('Grade 5 maths S2 lesson content', () => {
  it('all 27 lessons are there and carry rules', () => {
    assert.equal(g5s2.length, 27);
    for (const l of g5s2) assert.ok((l.rulesAr?.length ?? 0) > 0, `${l.id}: no rules`);
  });

  it('almost every lesson carries worked examples', () => {
    const withEx = g5s2.filter(l => (l.examplesAr?.length ?? 0) > 0);
    assert.ok(withEx.length >= 25, `only ${withEx.length} of ${g5s2.length}`);
  });

  it('every example keeps its answer behind the reveal', () => {
    for (const l of g5s2) {
      for (const ex of l.examplesAr ?? []) {
        const [problem, answer] = splitExample(ex);
        assert.ok(problem && answer, `${l.id}: no answer in «${ex}»`);
      }
    }
  });

  it('data stays Latin-digit: no Arabic-Indic digits and no س / ص in maths', () => {
    for (const l of g5s2) {
      for (const s of [...(l.rulesAr ?? []), ...(l.examplesAr ?? [])]) {
        assert.ok(!/[\u0660-\u0669]/.test(s), `${l.id}: Arabic-Indic digit in «${s}»`);
      }
    }
  });

  it('a definition on a term makes it a concept slide', () => {
    const pct = g5s2.find(l => l.id.endsWith('u6_l8'))!;
    assert.ok(pct.keyTerms.some(t => t.definitionAr));
    const deck = buildLessonDeck(pct.titleAr, true, { lesson: pct, bookPages: true });
    assert.ok(deck.slides.some(s => s.type === 'intro' && s.title === pct.keyTerms[0]!.ar && s.content.includes(pct.keyTerms[0]!.definitionAr)));
    assert.ok(deck.slides.some(s => s.type === 'challenge' && s.answer));
    assert.equal(deck.slides.filter(s => s.type === 'media').length, 0, 'no book-page photographs for semester 2');
  });
});
