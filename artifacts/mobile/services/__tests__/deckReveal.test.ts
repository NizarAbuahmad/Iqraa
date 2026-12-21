/**
 * Which slides an export splits into an ask page and an answer page —
 * services/deckReveal.ts, shared by the PDF and PowerPoint exports.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { exportPages, hasAnswerReveal } from '../deckReveal.ts';
import type { ActivitySlide } from '../ai/AIService.ts';

const s = (over: Partial<ActivitySlide>): ActivitySlide =>
  ({ slideNumber: 1, type: 'reveal', title: 'ت', content: 'نص', durationSeconds: 0, ...over }) as ActivitySlide;

const question = s({ type: 'question', options: ['أ', 'ب', 'ج'], correctIndex: 1 });
const challenge = s({ type: 'challenge', answer: 'x = 3' });

describe('hasAnswerReveal', () => {
  it('picks a multiple-choice slide with a marked option and a challenge with an answer', () => {
    assert.equal(hasAnswerReveal(question, 2), true);
    assert.equal(hasAnswerReveal(challenge, 2), true);
  });

  it('leaves a check with nothing to reveal as one page', () => {
    assert.equal(hasAnswerReveal(s({ type: 'challenge' }), 2), false);
    assert.equal(hasAnswerReveal(s({ type: 'challenge', answer: '  ' }), 2), false);
    assert.equal(hasAnswerReveal(s({ type: 'question', options: ['أ', 'ب'] }), 2), false);
    assert.equal(hasAnswerReveal(s({ type: 'question', options: ['أ', 'ب'], correctIndex: 2 }), 2), false);
    assert.equal(hasAnswerReveal(s({ type: 'question', options: [], correctIndex: 0 }), 2), false);
  });

  it('never splits the title slide, another type, or a slide drawn in a layout', () => {
    assert.equal(hasAnswerReveal(challenge, 0), false);
    // Other types carry an `answer` too, but no export prints it.
    assert.equal(hasAnswerReveal(s({ type: 'relay-problem', answer: '7' }), 2), false);
    // A layout is drawn by its own branch, which never printed the answer.
    assert.equal(hasAnswerReveal({ ...challenge, layout: 'statement', content: 'جملة واحدة.' }, 2), false);
  });
});

describe('exportPages', () => {
  it('puts the answer page straight after its ask page, both keeping the slide index', () => {
    const title = s({ type: 'intro' });
    const pages = exportPages([title, question, s({ type: 'summary' }), challenge]);
    assert.deepEqual(
      pages.map(p => [p.index, p.showAnswer]),
      [[0, true], [1, false], [1, true], [2, true], [3, false], [3, true]],
    );
    assert.equal(pages[1]!.slide, question);
  });
});
