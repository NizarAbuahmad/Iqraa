import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { IDEA_STATUSES, applyIdeaAnswer, ideaStatusLabel } from '../ideaReplies.ts';

describe('applyIdeaAnswer', () => {
  const items = [
    { id: 'a', status: 'received' as const, reply: '' },
    { id: 'b', status: 'received' as const, reply: '' },
  ];
  it('updates in place on «all» or when the status still matches the filter', () => {
    const r1 = applyIdeaAnswer(items, 2, 'all', { id: 'a', status: 'planned', reply: 'x' });
    assert.deepEqual(r1.items[0], { id: 'a', status: 'planned', reply: 'x' });
    assert.equal(r1.total, 2);
    const r2 = applyIdeaAnswer(items, 2, 'received', { id: 'a', status: 'received', reply: 'x' });
    assert.equal(r2.items.length, 2);
    assert.equal(r2.total, 2);
  });
  it('drops the idea and counts it out when its new status leaves the filter', () => {
    const r = applyIdeaAnswer(items, 5, 'received', { id: 'a', status: 'built', reply: 'x' });
    assert.deepEqual(r.items.map(i => i.id), ['b']);
    assert.equal(r.total, 4);
  });
  it('leaves the list alone for an id it does not hold', () => {
    const r = applyIdeaAnswer(items, 2, 'received', { id: 'zzz', status: 'built', reply: '' });
    assert.equal(r.items.length, 2);
    assert.equal(r.total, 2);
  });
});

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
