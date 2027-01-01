import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { BOOK_ANSWER_DRAWINGS } from '@workspace/curriculum/bookAnswerDrawings';
import { loadBookLesson, type BookPackFile } from '@workspace/curriculum/book-lessons';
import { resolveFigure } from '@workspace/figure';

import { bookDeck } from '../ai/bookFirst.ts';
import { visualForSlide } from '../deckVisuals.ts';
import { hasOwnRevealBlock } from '../slideAnswer.ts';
import type { ClassroomActivity } from '../ai/AIService.ts';

test('a written-answer question gets a reveal button; one with choices reveals through them', () => {
  assert.equal(hasOwnRevealBlock({ type: 'question', answer: '3 cm' }), true);
  assert.equal(hasOwnRevealBlock({ type: 'question', answer: '3 cm', options: [] }), true);
  assert.equal(hasOwnRevealBlock({ type: 'question', answer: 'أ', options: ['أ', 'ب'] }), false);
  assert.equal(hasOwnRevealBlock({ type: 'challenge', answer: 'x' }), true);
  assert.equal(hasOwnRevealBlock({ type: 'question' }), false);
});

const lesson = async (id: string) => (await loadBookLesson(id))!;
const deckOf = async (id: string) =>
  bookDeck({ title: 't', slides: [{ slideNumber: 1, type: 'intro', title: 'c', content: 'c', durationSeconds: 0 }] } as unknown as ClassroomActivity, await lesson(id), { language: 'arabic' });

test('the velocity example (page 10) shows its drawing with the answer, not with the question', async () => {
  const deck = await deckOf('kbl-phys-s1-nccd-u1_l1');
  const slide = deck.slides.find((s) => s.content.includes('v = 3 m/s'))!;
  assert.equal(slide.visual, undefined, 'the drawing must not be up with the question');
  const figure = resolveFigure(slide.answerFigure);
  assert.deepEqual(figure?.kind === 'vectors' && figure.vectors, [{ from: [0, 0], to: [0, 3], label: 'v' }]);
  assert.equal(hasOwnRevealBlock(slide), true, 'and there is a button that brings it up');
});

test('every answer drawing is drawable and as long as its answer says', async () => {
  // Length in the drawing's units: centimetres at the scale the answer chooses.
  const lengths: Record<string, number[]> = {
    a7: [3], a14: [4], a15: [8], a16: [2], a17: [4], a18: [5], a19: [7.5], a43: [3, 3],
  };
  const seen: string[] = [];
  for (const id of ['kbl-phys-s1-nccd-u1_l1', 'kbl-phys-s1-nccd-u2_l3']) {
    for (const q of (await lesson(id)).questions) {
      if (!BOOK_ANSWER_DRAWINGS[q.id]) continue;
      const figure = resolveFigure(BOOK_ANSWER_DRAWINGS[q.id]);
      assert.equal(figure?.kind, 'vectors', q.id);
      const short = q.id.split('-').pop()!;
      seen.push(short);
      assert.deepEqual(figure?.kind === 'vectors' && figure.vectors.map((v) => Math.hypot(v.to[0] - v.from[0], v.to[1] - v.from[1])), lengths[short], q.id);
    }
  }
  assert.deepEqual(seen.sort(), Object.keys(lengths).sort());
});

const PACK_DIR = join(dirname(fileURLToPath(import.meta.url)), '../../../../lib/curriculum/src/data/book-lessons');

// Charts, angles and shapes were dropped by the gate meant for model-written slides.
test("every book question's own drawing appears on its slide, in every book", async () => {
  const undrawn: string[] = [];
  for (const file of readdirSync(PACK_DIR).filter((f) => f.endsWith('.ts'))) {
    const pack = (await import(pathToFileURL(join(PACK_DIR, file)).href)).default as BookPackFile;
    for (const l of pack.lessons) {
      for (const s of (await deckOf(l.lessonId)).slides) {
        if (s.type === 'question' && s.visual && !visualForSlide(s)) undrawn.push(`${l.lessonId}: ${s.content.slice(0, 40)}`);
      }
    }
  }
  assert.deepEqual(undrawn, []);
});
