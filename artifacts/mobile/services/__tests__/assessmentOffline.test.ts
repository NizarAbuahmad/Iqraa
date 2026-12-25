import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { METHODS, LEVELS, validateSheet, usesLevels, type AssessmentMethodRequest } from '@workspace/assessment-methods';
import { buildOfflineAssessmentSheet } from '@/services/ai/assessmentOffline.ts';

const BASE = {
  subject: 'الرياضيات', grade: 'الصف العاشر', topic: 'قانون الجيوب',
  objectives: ['يحلّ مثلثًا باستخدام قانون الجيوب'], contextSource: 'teacher' as const,
};
const req = (methodId: AssessmentMethodRequest['methodId'], language: 'arabic' | 'english', extra: Partial<AssessmentMethodRequest> = {}): AssessmentMethodRequest =>
  ({ ...BASE, methodId, language, ...extra });

describe('offline assessment sheets', () => {
  for (const m of METHODS) for (const language of ['arabic', 'english'] as const) {
    it(`${m.id} / ${language}: passes the shared validator`, () => {
      for (const variant of [0, 1, 2]) {
        const sheet = buildOfflineAssessmentSheet(req(m.id, language), variant);
        assert.deepEqual(validateSheet(sheet), [], `variant ${variant}`);
        assert.equal(sheet.methodId, m.id);
        assert.equal(sheet.instrument.kind, m.instrument);
      }
    });
  }
  it('every method differs from every other on task and instrument text', () => {
    const sheets = METHODS.map((m) => buildOfflineAssessmentSheet(req(m.id, 'arabic')));
    assert.equal(new Set(sheets.map((s) => JSON.stringify(s.task))).size, METHODS.length);
    assert.equal(new Set(sheets.map((s) => JSON.stringify(s.instrument))).size, METHODS.length);
  });
  it('the objective text reaches the sheet', () => {
    const s = buildOfflineAssessmentSheet(req('performance', 'arabic'));
    assert.ok(JSON.stringify(s).includes('قانون الجيوب') || JSON.stringify(s).includes('يحلّ مثلثًا'));
  });
  it('two objectives are both used', () => {
    const s = buildOfflineAssessmentSheet(req('oral', 'arabic', { objectives: ['هدف أول مميز', 'هدف ثان مميز'] }));
    const text = JSON.stringify(s);
    assert.ok(text.includes('هدف أول مميز') && text.includes('هدف ثان مميز'));
  });
  it('checklist has no levels; levelled kinds carry four descriptors per criterion', () => {
    for (const m of METHODS) {
      const s = buildOfflineAssessmentSheet(req(m.id, 'arabic'));
      for (const c of s.instrument.criteria) {
        if (usesLevels(m.instrument)) assert.equal(c.levels?.length, LEVELS.length);
        else assert.equal(c.levels, undefined);
      }
    }
  });
  it('a first-grade request uses the plain wording variant (shorter items)', () => {
    const plain = buildOfflineAssessmentSheet(req('oral', 'arabic', { grade: 'الصف الأول' }));
    const normal = buildOfflineAssessmentSheet(req('oral', 'arabic'));
    assert.ok(plain.task.items[0]!.text.length < normal.task.items[0]!.text.length);
  });
  it('exit ticket: the first item always has a checkable answer, at every variant', () => {
    const cases = [
      req('exit-ticket', 'arabic'),
      req('exit-ticket', 'english'),
      req('exit-ticket', 'arabic', { grade: 'الصف الأول' }),
      req('exit-ticket', 'english', { grade: 'Grade 1' }),
    ];
    for (const r of cases) for (let variant = 0; variant <= 6; variant++) {
      const s = buildOfflineAssessmentSheet(r, variant);
      const first = s.task.items[0]!;
      assert.ok(first.modelAnswer && first.modelAnswer.trim().length > 0, `${r.language}/${r.grade} v${variant}`);
      assert.ok(!/لا إجابة واحدة|no single right answer/i.test(first.modelAnswer!), `${r.language}/${r.grade} v${variant}`);
      assert.ok(/السؤال الأول|first question/.test(s.instrument.reteach ?? ''));
    }
  });
  it('banned wording never appears', () => {
    for (const m of METHODS) for (const language of ['arabic', 'english'] as const) {
      const text = JSON.stringify(buildOfflineAssessmentSheet(req(m.id, language)));
      for (const bad of ['طلاب', 'تم التحقق', 'منزلي', 'اً']) assert.ok(!text.includes(bad), `${m.id}/${language}: ${bad}`);
    }
  });
});
