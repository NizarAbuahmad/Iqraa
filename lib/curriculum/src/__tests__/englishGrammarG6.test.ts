import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { GRAMMAR_UNITS_G6, NOT_COVERED_G6 } from '../englishGrammarG6.ts';
import { offeredGrammar } from '../englishGrammar.ts';

const L = (u: string) => `kbl-g6-eng-${/^u[1-4]_/.test(u) ? 's1' : 's2'}-nccd-${u}`;
const IDS = ['u1_l1', 'u2_l1', 'u3_l1', 'u4_l1', 'u5_l1', 'u6_l1', 'u7_l1', 'u8_l1'].map(L);

describe('Grade 6 grammar units', () => {
  it('are the grammar lessons in hub order, all unsigned', () => {
    assert.deepEqual(GRAMMAR_UNITS_G6.map(u => u.lessonId), IDS);
    for (const u of GRAMMAR_UNITS_G6) {
      assert.equal(u.reviewedBy, null, u.lessonId);
      assert.equal(offeredGrammar(u.lessonId), null, u.lessonId);
      assert.deepEqual(u.patterns, []);
    }
  });
  it('have a not-covered note each, in plain text the form can print', () => {
    assert.deepEqual(Object.keys(NOT_COVERED_G6).sort(), [...IDS].sort());
    for (const id of IDS) {
      const notes = NOT_COVERED_G6[id]!;
      assert.ok(notes.length >= 3, id);
      for (const n of notes) {
        assert.ok(!/["&<>]/.test(n), `${id}: ${n}`);
        assert.ok(!/[ء-ي]و[A-Za-z]|(^|\s)و[A-Za-z]/.test(n), `${id}: «و» glued to an English word: ${n}`);
      }
    }
  });
});
