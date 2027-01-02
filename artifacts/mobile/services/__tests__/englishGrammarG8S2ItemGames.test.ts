/**
 * The ten authored Grade 8 Semester 2 lessons on the app side (spec:
 * docs/superpowers/specs/2027-01-01-english-corner-grammar-g8-s2-design.md): Choose, Build and True or false
 * on hand-written items, no Yes or No, and a True or false that plays no sound. The should and shouldn't
 * lesson (u9_l4) is grammar-only, with no words.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { allGrammarSpoken, grammarUnit, unitSentences } from '@workspace/curriculum/englishGrammar';
import { makeRng } from '../publicGames/rng.ts';
import {
  buildChooseRound,
  buildSentenceRound,
  buildTrueFalseRound,
  grammarActivityAvailable,
  isSentenceBuilt,
  isSilentTrueFalse,
} from '../englishHub/games.ts';

const LESSONS = ['u6_l1', 'u6_l4', 'u7_l1', 'u7_l4', 'u8_l1', 'u8_l3', 'u9_l1', 'u9_l4', 'u10_l1', 'u10_l3']
  .map(s => `kbl-g8-eng-s2-nccd-${s}`);
const SEEDS = [1, 2, 3, 4, 5, 6];
const sentences = (id: string) => unitSentences(grammarUnit(id)!);

describe('Grade 8 Semester 2 authored lessons in the app', () => {
  it('offer Choose, Build and True or false on every lesson, and never Yes or No', () => {
    assert.equal(LESSONS.length, 10);
    for (const id of LESSONS) {
      const s = sentences(id);
      assert.equal(grammarActivityAvailable('grammar-choose', s), true, id);
      assert.equal(grammarActivityAvailable('grammar-build', s), true, id);
      assert.equal(grammarActivityAvailable('grammar-true', s), true, id);
      assert.equal(grammarActivityAvailable('grammar-yesno', s), false, id);
    }
  });

  it('Choose: the right option is the answer, and it differs from the distractor', () => {
    for (const id of LESSONS) for (const seed of SEEDS) {
      const round = buildChooseRound(sentences(id), makeRng(seed));
      assert.ok(round.length >= 6, id);
      for (const q of round) {
        assert.equal(q.options[q.answerIndex], q.sentence.choose!.right, id);
        assert.notEqual(q.options[0], q.options[1], id);
      }
    }
  });

  it('Build: the tiles are the whole sentence, and the tiles in order are judged right', () => {
    for (const id of LESSONS) for (const seed of SEEDS) {
      const round = buildSentenceRound(sentences(id), makeRng(seed));
      assert.ok(round.length >= 6, id);
      for (const q of round) {
        assert.ok(!q.prompt, `${id}: ${q.sentence.text}`);
        assert.equal(q.tiles.length, q.sentence.build!.tokens.length);
        assert.equal(isSentenceBuilt(q.sentence.build!.tokens.map(text => ({ text })), q.sentence), true, q.sentence.text);
      }
    }
  });

  it('True or false: the sentence or its twin, no picture, half true, and silent', () => {
    for (const id of LESSONS) for (const seed of SEEDS) {
      const round = buildTrueFalseRound(sentences(id), makeRng(seed));
      assert.ok(round.length >= 6, `${id}: a round of ${round.length}`);
      for (const q of round) {
        assert.equal(q.pictureWord, null);
        assert.equal(q.text, q.isTrue ? q.sentence.text : q.sentence.claim!.falseText);
        assert.equal(isSilentTrueFalse(q.sentence), true, q.text);
      }
      assert.equal(round.filter(q => q.isTrue).length, round.length / 2, id);
    }
  });

  it('no authored twin is voiced', () => {
    const spoken = new Set(allGrammarSpoken());
    const trues = new Set(LESSONS.flatMap(id => sentences(id).map(x => x.text)));
    for (const id of LESSONS) for (const x of sentences(id)) {
      assert.ok(spoken.has(x.text), x.text);
      assert.ok(!spoken.has(x.claim!.falseText) || trues.has(x.claim!.falseText), `voiced twin «${x.claim!.falseText}»`);
    }
  });
});
