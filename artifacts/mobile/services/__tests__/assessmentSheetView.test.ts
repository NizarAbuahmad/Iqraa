import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { METHODS } from '@workspace/assessment-methods';

import { buildOfflineAssessmentSheet } from '../ai/assessmentOffline.ts';
import { assessmentExportTitle, assessmentPreviewRows, assessmentSummary } from '../assessmentSheetView.ts';

const sheet = (id: string, ar: boolean) => buildOfflineAssessmentSheet({
  methodId: id as never, subject: 'Mathematics', grade: 'Grade 10', topic: 'T', objectives: ['o'],
  language: ar ? 'arabic' : 'english', contextSource: 'teacher',
});

describe('assessmentPreviewRows', () => {
  it('numbers from 1 and one row per item', () => {
    const s = sheet('oral', false);
    const rows = assessmentPreviewRows(s, false);
    assert.equal(rows.length, s.task.items.length);
    assert.equal(rows[0]!.n, 1);
    assert.equal(rows.at(-1)!.n, s.task.items.length);
    assert.ok(rows.every(r => typeof r.tag === 'string'));
    assert.ok(rows.some(r => r.tag.length > 0));
  });
  it('items without answers carry an empty tag', () => {
    assert.ok(assessmentPreviewRows(sheet('observation', true), true).every(r => r.tag === ''));
  });
});

describe('assessmentSummary', () => {
  for (const m of METHODS) for (const ar of [true, false]) {
    it(`${m.id} ${ar ? 'ar' : 'en'} names the method`, () => {
      const t = assessmentSummary(m.id, 3, ar);
      assert.ok(t.includes(ar ? m.ar : m.en));
      assert.ok(t.includes('3'));
    });
  }
  it('Arabic uses the dual / singular forms', () => {
    assert.ok(assessmentSummary('oral', 1, true).includes('هدف واحد'));
    assert.ok(assessmentSummary('oral', 2, true).includes('هدفان'));
  });
});

describe('assessmentExportTitle', () => {
  for (const m of METHODS) for (const ar of [true, false]) {
    it(`${m.id} ${ar ? 'ar' : 'en'} contains the topic`, () => {
      const t = assessmentExportTitle(m.id, 'المشتقة', ar);
      assert.ok(t.length > 0 && t.includes('المشتقة') && t.includes(ar ? m.ar : m.en));
    });
  }
});
