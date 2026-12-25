import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ASSESSMENT_METHOD_IDS, METHODS, LEVELS, methodRow, usesLevels, validateSheet, parseAssessmentRequest,
  type AssessmentSheet, type MethodRow,
} from '../index.ts';

/** A minimal valid sheet for a row, built at the row's lower counts. */
function sampleSheet(row: MethodRow): AssessmentSheet {
  const levelled = usesLevels(row.instrument);
  return {
    methodId: row.id,
    task: {
      title: 'عنوان',
      teacherNote: 'ملاحظة',
      items: Array.from({ length: row.items.min }, (_, i) => ({
        text: `بند ${i + 1}`,
        ...(row.itemsHaveAnswers ? { modelAnswer: `إجابة ${i + 1}` } : {}),
      })),
    },
    instrument: {
      kind: row.instrument,
      criteria: Array.from({ length: row.criteria.min }, (_, i) => ({
        text: `معيار ${i + 1}`,
        ...(levelled ? { levels: LEVELS.map((l) => `${l.ar} ${i + 1}`) } : {}),
      })),
      ...(row.needsReteach ? { reteach: 'أعيد تدريس هذا الجزء' } : {}),
    },
  };
}

describe('method table', () => {
  it('pins the ids in order (append only)', () => {
    assert.deepEqual([...ASSESSMENT_METHOD_IDS], ['observation', 'oral', 'performance', 'self-peer', 'exit-ticket']);
    assert.deepEqual(METHODS.map((m) => m.id), [...ASSESSMENT_METHOD_IDS]);
  });
  it('every row has every field, in both languages', () => {
    for (const m of METHODS) {
      for (const k of ['ar', 'en', 'descAr', 'descEn', 'taskHeadingAr', 'taskHeadingEn', 'instrumentHeadingAr', 'instrumentHeadingEn'] as const) {
        assert.ok(m[k].trim().length > 0, `${m.id}.${k} is empty`);
      }
      assert.ok(m.items.min >= 1 && m.items.max >= m.items.min, `${m.id} items range`);
      assert.ok(m.criteria.max >= m.criteria.min, `${m.id} criteria range`);
    }
  });
  it('four levels, in the agreed order', () => {
    assert.deepEqual(LEVELS.map((l) => l.ar), ['متقن', 'جيد', 'يحتاج تدريبًا', 'لم يبدأ بعد']);
  });
  it('exit ticket has no criteria and needs a reteach line; oral and exit ticket carry answers', () => {
    const exit = methodRow('exit-ticket')!;
    assert.equal(exit.criteria.max, 0);
    assert.equal(exit.needsReteach, true);
    assert.equal(methodRow('oral')!.itemsHaveAnswers, true);
    assert.equal(exit.itemsHaveAnswers, true);
    assert.equal(methodRow('observation')!.instrument, 'checklist');
  });
  it('methodRow is undefined for an unknown id', () => {
    assert.equal(methodRow('portfolio'), undefined);
  });
});

describe('validateSheet', () => {
  for (const row of METHODS) {
    it(`${row.id}: accepts a sheet at the lower counts and at the upper counts`, () => {
      assert.deepEqual(validateSheet(sampleSheet(row)), []);
      const big = sampleSheet(row);
      big.task.items = Array.from({ length: row.items.max }, (_, i) => ({ text: `بند ${i}`, ...(row.itemsHaveAnswers ? { modelAnswer: 'ج' } : {}) }));
      assert.deepEqual(validateSheet(big), []);
    });
    it(`${row.id}: rejects too few and too many items`, () => {
      const few = sampleSheet(row);
      few.task.items = few.task.items.slice(0, row.items.min - 1);
      assert.ok(validateSheet(few).length > 0);
      const many = sampleSheet(row);
      many.task.items = Array.from({ length: row.items.max + 1 }, (_, i) => ({ text: `بند ${i}`, ...(row.itemsHaveAnswers ? { modelAnswer: 'ج' } : {}) }));
      assert.ok(validateSheet(many).length > 0);
    });
    it(`${row.id}: rejects the wrong instrument kind`, () => {
      const s = sampleSheet(row);
      s.instrument.kind = row.instrument === 'rubric' ? 'checklist' : 'rubric';
      assert.ok(validateSheet(s).some((p) => /kind/.test(p)));
    });
  }
  it('rejects a levelled criterion that lacks one of the four descriptors', () => {
    const s = sampleSheet(methodRow('performance')!);
    s.instrument.criteria[0]!.levels = ['أ', 'ب', 'ج'];
    assert.ok(validateSheet(s).some((p) => /levels/.test(p)));
  });
  it('rejects a missing model answer on oral', () => {
    const s = sampleSheet(methodRow('oral')!);
    delete s.task.items[0]!.modelAnswer;
    assert.ok(validateSheet(s).some((p) => /modelAnswer/.test(p)));
  });
  it('rejects an exit ticket without a reteach line, and a checklist that carries levels', () => {
    const e = sampleSheet(methodRow('exit-ticket')!);
    delete e.instrument.reteach;
    assert.ok(validateSheet(e).some((p) => /reteach/.test(p)));
    const c = sampleSheet(methodRow('observation')!);
    c.instrument.criteria[0]!.levels = ['a', 'b', 'c', 'd'];
    assert.ok(validateSheet(c).some((p) => /levels/.test(p)));
  });
  it('rejects non-array criteria and items instead of coercing them to empty', () => {
    for (const bad of ['x', {}, null]) {
      const e = sampleSheet(methodRow('exit-ticket')!);
      (e.instrument as { criteria: unknown }).criteria = bad;
      assert.ok(validateSheet(e).some((p) => /criteria must be an array/.test(p)), `criteria ${JSON.stringify(bad)}`);
    }
    const i = sampleSheet(methodRow('exit-ticket')!);
    (i.task as { items: unknown }).items = 'x';
    assert.ok(validateSheet(i).some((p) => /items must be an array/.test(p)));
  });
  it('rejects non-objects, unknown methods and empty text', () => {
    assert.ok(validateSheet(null).length > 0);
    assert.ok(validateSheet({ methodId: 'portfolio' }).length > 0);
    const s = sampleSheet(methodRow('observation')!);
    s.task.items[0]!.text = '  ';
    assert.ok(validateSheet(s).length > 0);
  });
});

describe('parseAssessmentRequest', () => {
  const ok = { methodId: 'oral', subject: 'الرياضيات', grade: 'الصف العاشر', topic: 'قانون الجيوب', objectives: ['يحلّ مثلثات'], language: 'arabic' };
  it('accepts a good request and trims objectives', () => {
    const r = parseAssessmentRequest({ ...ok, objectives: ['  يحلّ مثلثات  '] });
    assert.equal(r.ok, true);
    if (r.ok) assert.deepEqual(r.value.objectives, ['يحلّ مثلثات']);
  });
  it('rejects an unknown method, no objective, three objectives, an over-long one', () => {
    assert.equal(parseAssessmentRequest({ ...ok, methodId: 'portfolio' }).ok, false);
    assert.equal(parseAssessmentRequest({ ...ok, objectives: [] }).ok, false);
    assert.equal(parseAssessmentRequest({ ...ok, objectives: ['a', 'b', 'c'] }).ok, false);
    assert.equal(parseAssessmentRequest({ ...ok, objectives: ['x'.repeat(401)] }).ok, false);
    assert.equal(parseAssessmentRequest({ ...ok, topic: '' }).ok, false);
  });
  it('keeps bookFigureCount only when finite and non-negative', () => {
    const keep = parseAssessmentRequest({ ...ok, bookFigureCount: 3 });
    if (keep.ok) assert.equal(keep.value.bookFigureCount, 3);
    for (const bad of [-1, NaN, Infinity]) {
      const r = parseAssessmentRequest({ ...ok, bookFigureCount: bad });
      assert.equal(r.ok && 'bookFigureCount' in r.value, false);
    }
  });
  it('carries what a regenerate says to avoid, strings only, and nothing when it says nothing', () => {
    const r = parseAssessmentRequest({ ...ok, regenerate: true, avoid: ['سؤال سابق', 3, ' '], excludeVariantIds: ['v1', null] });
    assert.ok(r.ok);
    assert.deepEqual(r.value.avoid, ['سؤال سابق']);
    assert.deepEqual(r.value.excludeVariantIds, ['v1']);
    for (const none of [{}, { avoid: 'x', excludeVariantIds: {} }, { avoid: [], excludeVariantIds: [] }]) {
      const plain = parseAssessmentRequest({ ...ok, ...none });
      assert.ok(plain.ok && !('avoid' in plain.value) && !('excludeVariantIds' in plain.value));
    }
  });
  it('defaults language to arabic and forces contextSource teacher', () => {
    const r = parseAssessmentRequest({ ...ok, language: undefined, contextSource: 'curriculum' });
    assert.equal(r.ok, true);
    if (r.ok) { assert.equal(r.value.language, 'arabic'); assert.equal(r.value.contextSource, 'teacher'); }
  });
});
