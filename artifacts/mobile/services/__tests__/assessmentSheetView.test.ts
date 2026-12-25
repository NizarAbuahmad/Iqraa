import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { METHODS, validateSheet } from '@workspace/assessment-methods';

import { buildOfflineAssessmentSheet } from '../ai/assessmentOffline.ts';
import {
  assessmentExportTitle, assessmentPreviewRows, assessmentPreviewShape, assessmentSummary, chosenObjectives,
  objectiveChipLabel, withSheetCriterion, withSheetItem, withSheetNote, withSheetReteach,
} from '../assessmentSheetView.ts';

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

describe('assessmentPreviewShape', () => {
  for (const m of METHODS) {
    it(`${m.id}: the fewest items, tagged like a real sheet`, () => {
      const shape = assessmentPreviewShape(m.id, true);
      assert.equal(shape.length, m.items.min);
      assert.equal(shape[0]!.tag, assessmentPreviewRows(sheet(m.id, true), true)[0]!.tag);
    });
  }
  it('an unknown method has no shape', () => assert.deepEqual(assessmentPreviewShape('nope', true), []));
});

describe('chosenObjectives', () => {
  const book = ['a', 'b', 'c'];
  const choose = (options: string[], picked: string[], typed: string) => chosenObjectives(options, new Set(picked), typed, 2, 400);
  it('a lesson with no objectives uses the typed text alone', () => {
    assert.deepEqual(choose([], [], '  mine '), ['mine']);
    assert.deepEqual(choose([], [], '   '), []);
  });
  it('book order, then the typed one, cut at the cap', () => {
    assert.deepEqual(choose(book, ['2', '0'], ''), ['a', 'c']);
    assert.deepEqual(choose(book, ['1'], 'mine'), ['b', 'mine']);
    assert.deepEqual(choose(book, ['0', '1'], 'mine'), ['a', 'b']);
  });
  it('the same objective typed again is not counted twice, and a stale tick picks nothing', () => {
    assert.deepEqual(choose(book, ['1'], 'b'), ['b']);
    assert.deepEqual(choose(book, ['9'], ''), []);
  });
});

describe('editing a sheet', () => {
  it('changes one item or criterion, keeps the sheet valid and leaves the original alone', () => {
    const before = sheet('oral', true);
    const copy = structuredClone(before);
    const item = withSheetItem(before, 1, { text: 'سؤالي' });
    assert.equal(item.task.items[1]!.text, 'سؤالي');
    assert.equal(item.task.items[1]!.modelAnswer, before.task.items[1]!.modelAnswer);
    const crit = withSheetCriterion(item, 0, { text: 'معياري' });
    assert.equal(crit.instrument.criteria[0]!.text, 'معياري');
    assert.deepEqual(crit.instrument.criteria[0]!.levels, before.instrument.criteria[0]!.levels);
    assert.deepEqual(validateSheet(crit), []);
    assert.deepEqual(before, copy);
  });
  it('changes the teacher note and the reteach line, and nothing else', () => {
    const before = sheet('exit-ticket', true);
    const copy = structuredClone(before);
    const after = withSheetReteach(withSheetNote(before, 'ملاحظتي'), 'سطري');
    assert.deepEqual(after, {
      ...copy,
      task: { ...copy.task, teacherNote: 'ملاحظتي' },
      instrument: { ...copy.instrument, reteach: 'سطري' },
    });
    assert.deepEqual(validateSheet(after), []);
    assert.deepEqual(before, copy);
  });
});

describe('objectives longer than the API takes', () => {
  const long = `${'كلمة '.repeat(100)}نهاية`;
  it('are cut at a word for the request, and shorter still on the chip', () => {
    const [sent] = chosenObjectives([long], new Set(['0']), '', 2, 400);
    assert.ok(sent!.length <= 400 && sent!.endsWith('كلمة'));
    const chip = objectiveChipLabel(long);
    assert.ok(chip.length <= 141 && chip.endsWith('كلمة…'));
  });
  it('a normal one is left as it is', () => assert.equal(objectiveChipLabel('أن يحل معادلة'), 'أن يحل معادلة'));
});
