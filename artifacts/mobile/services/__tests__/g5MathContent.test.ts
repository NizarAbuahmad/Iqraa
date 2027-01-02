/**
 * Grade 5 maths semester 1 carries the book's own rules, definitions and worked
 * examples (transcribed from the student-book pages). Without them every one of
 * these decks was three photographs of the book and a handful of generic slides.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { KB_LESSONS } from '../knowledgeBase.ts';
import { buildLessonDeck, splitExample } from '../lessonSlides.ts';

const g5s1 = KB_LESSONS.filter(l => l.id.startsWith('kbl-g5-math-s1-nccd-'));

describe('Grade 5 maths S1 lesson content', () => {
  it('most lessons now carry rules or examples', () => {
    const withText = g5s1.filter(l => (l.rulesAr?.length ?? 0) + (l.examplesAr?.length ?? 0) > 0);
    assert.ok(withText.length >= 22, `only ${withText.length} of ${g5s1.length}`);
  });

  it('every example keeps its answer behind the reveal', () => {
    for (const l of g5s1) {
      for (const ex of l.examplesAr ?? []) {
        const [problem, answer] = splitExample(ex);
        assert.ok(problem && answer, `${l.id}: no answer in «${ex}»`);
      }
    }
  });

  it('a definition on a term makes it a concept slide', () => {
    const neg = g5s1.find(l => l.id.endsWith('u1_l4'))!;
    assert.ok(neg.keyTerms.some(t => t.definitionAr));
    const deck = buildLessonDeck(neg.titleAr, true, { lesson: neg, bookPages: true });
    assert.ok(deck.slides.some(s => s.type === 'intro' && s.title === neg.keyTerms[0]!.ar && s.content.includes(neg.keyTerms[0]!.definitionAr)));
    // a maths lesson pastes no book page at all (auditor, 2026-12-20): its text is on the slides
    assert.equal(deck.slides.filter(s => s.type === 'media').length, 0, 'no book page on a maths deck');
    assert.ok(deck.slides.some(s => s.type === 'challenge' && s.answer));
  });
});
