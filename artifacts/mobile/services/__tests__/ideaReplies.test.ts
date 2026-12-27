import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { IDEA_STATUSES, ideaStatusLabel } from '../ideaReplies.ts';

describe('idea statuses', () => {
  it('match the API exactly, in the same order', () => {
    const api = readFileSync(join(import.meta.dirname, '..', '..', '..', 'api-server', 'src', 'lib', 'feedbackReply.ts'), 'utf8');
    const m = api.match(/IDEA_STATUSES = \[([^\]]+)\] as const/);
    assert.ok(m, 'IDEA_STATUSES not found in the API');
    const apiList = m[1]!.split(',').map(s => s.trim().replace(/"/g, ''));
    assert.deepEqual([...IDEA_STATUSES], apiList);
  });

  it('have a label in both languages, all different, and no banned wording', () => {
    for (const lang of ['ar', 'en'] as const) {
      const labels = IDEA_STATUSES.map(s => ideaStatusLabel(s, lang));
      assert.ok(labels.every(l => l.length > 0));
      assert.equal(new Set(labels).size, IDEA_STATUSES.length);
      assert.ok(labels.every(l => !/طلاب|اقرأ|Iqraa/.test(l)));
    }
    assert.equal(ideaStatusLabel('built', 'ar'), 'نفّذناها');
    assert.equal(ideaStatusLabel('not_now', 'ar'), 'ليس الآن');
  });
});
