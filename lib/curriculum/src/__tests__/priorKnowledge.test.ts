/**
 * The prior-knowledge review is only as wide as `PRIOR_KNOWLEDGE_SOURCES`.
 * Before it existed the app read two Grade 10 maths files, and 21 other books
 * that print «تعلمت سابقًا» showed the option as "unavailable". This scans
 * `data/` so a new book with the box cannot be left out quietly.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  PRIOR_KNOWLEDGE_SOURCES,
  getPriorKnowledgeForUnit,
  unitsWithPriorKnowledge,
} from '../priorKnowledge.ts';

const DATA = join(dirname(fileURLToPath(import.meta.url)), '..', 'data');

function filesWithPriorKnowledge(): string[] {
  return readdirSync(DATA)
    .filter(f => /^iqra_curriculum_.*\.json$/.test(f))
    .filter(f => {
      const raw = JSON.parse(readFileSync(join(DATA, f), 'utf8')) as {
        units?: Array<{ prior_knowledge?: unknown }>;
      };
      return (raw.units ?? []).some(u => Array.isArray(u.prior_knowledge) && u.prior_knowledge.length > 0);
    });
}

describe('PRIOR_KNOWLEDGE_SOURCES', () => {
  it('covers every curriculum file whose units print prior knowledge', () => {
    const covered = new Set(PRIOR_KNOWLEDGE_SOURCES.map(s => s.file));
    const missing = filesWithPriorKnowledge().filter(f => !covered.has(f));
    assert.deepEqual(missing, [], `add these to PRIOR_KNOWLEDGE_SOURCES: ${missing.join(', ')}`);
  });

  it('names only files that exist', () => {
    const present = new Set(readdirSync(DATA));
    for (const s of PRIOR_KNOWLEDGE_SOURCES) assert.ok(present.has(s.file), s.file);
  });

  it('gives every unit a distinct id (no two books collide)', () => {
    let total = 0;
    for (const s of PRIOR_KNOWLEDGE_SOURCES) {
      total += s.units.filter(u => (u.prior_knowledge ?? []).length > 0).length;
    }
    assert.equal(unitsWithPriorKnowledge().length, total);
  });
});

describe('getPriorKnowledgeForUnit', () => {
  it('returns the chemistry unit list as printed', () => {
    const list = getPriorKnowledgeForUnit('kbu-chem-s1-nccd-u1');
    assert.ok(list.length > 0);
    assert.ok(list.some(c => c.includes('الذرّة')));
  });

  it('still returns Grade 10 maths, which the app read before', () => {
    assert.ok(getPriorKnowledgeForUnit('kbu-math-s1-nccd-u1').length > 0);
  });

  it('returns [] for a unit with none, an unknown id, or nothing', () => {
    assert.deepEqual(getPriorKnowledgeForUnit('kbu-phys-s1-nccd-u1'), []);
    assert.deepEqual(getPriorKnowledgeForUnit('no-such-unit'), []);
    assert.deepEqual(getPriorKnowledgeForUnit(undefined), []);
  });

  it('hands out a copy, so a caller cannot edit the index', () => {
    const a = getPriorKnowledgeForUnit('kbu-chem-s1-nccd-u1');
    a.push('x');
    assert.ok(!getPriorKnowledgeForUnit('kbu-chem-s1-nccd-u1').includes('x'));
  });
});
