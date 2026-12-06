import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GUIDE_LABELS, MANAGER_GUIDE, MANAGER_GUIDE_INTRO, MANAGER_GUIDE_TITLE } from '../managerGuide.ts';

const root = join(import.meta.dirname, '..', '..');

describe('the school manager’s guide', () => {
  it('has the four topics the spec asks for, in Arabic and English, each non-empty', () => {
    assert.deepEqual(MANAGER_GUIDE.map(s => s.id), ['code', 'seeing', 'reviewing', 'leaving']);
    for (const s of MANAGER_GUIDE) {
      for (const l of ['ar', 'en'] as const) {
        assert.ok(s.title[l].trim().length > 0, `${s.id} title ${l}`);
        assert.ok(s.body[l].length > 0 && s.body[l].every(p => p.trim().length > 0), `${s.id} body ${l}`);
      }
      assert.equal(s.body.ar.length, s.body.en.length, `${s.id}: both languages say the same number of things`);
    }
    assert.ok(MANAGER_GUIDE_TITLE.ar && MANAGER_GUIDE_TITLE.en && MANAGER_GUIDE_INTRO.ar && MANAGER_GUIDE_INTRO.en);
  });

  it('every button or screen label it names still exists in the screen that owns it', () => {
    const gone = GUIDE_LABELS.filter(({ label, file }) => !readFileSync(join(root, file), 'utf8').includes(label));
    assert.deepEqual(gone, []);
  });

  it('every label it names is actually used in its Arabic text', () => {
    const all = MANAGER_GUIDE.map(s => s.body.ar.join('\n')).join('\n');
    const unused = GUIDE_LABELS.filter(({ label }) => !all.includes(label));
    assert.deepEqual(unused, []);
  });

  it('uses the brand spelling «إقرأ» and never the retired «اقرأ» as a name', () => {
    const text = JSON.stringify([MANAGER_GUIDE, MANAGER_GUIDE_TITLE, MANAGER_GUIDE_INTRO]);
    assert.ok(!text.includes('«اقرأ»'));
    assert.ok(!/\bIqraa?\b/.test(text.replace(/Iqrra/g, '')));
  });

  it('says «طلبة», never «طلاب» (ministry register)', () => {
    const text = JSON.stringify([MANAGER_GUIDE, MANAGER_GUIDE_TITLE, MANAGER_GUIDE_INTRO]);
    assert.ok(!text.includes('طلاب'));
  });

  it('promises nothing the product does not do: no ranking, no scores, no students', () => {
    const en = MANAGER_GUIDE.map(s => s.body.en.join(' ')).join(' ').toLowerCase();
    for (const bad of ['rank', 'leaderboard', 'score each teacher', 'student names']) {
      // The guide may say it does NOT do these; a bare mention in a negative sentence is fine.
      if (en.includes(bad)) assert.match(en, new RegExp(`(never|no|not|cannot|can't)[^.]*${bad}`), bad);
    }
  });
});
