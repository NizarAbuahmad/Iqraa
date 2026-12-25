import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { METHODS, parseAssessmentRequest, validateSheet } from '@workspace/assessment-methods';
import { buildAssessmentMethodRequest, type AssessmentMethodForm } from '../generatorRequests.ts';
import { resolveGeneratorGrounding } from '../kbContext.ts';
import { aiService } from '../ai/generators.ts';
import { buildOfflineAssessmentSheet } from '../ai/assessmentOffline.ts';

const form: AssessmentMethodForm = {
  methodId: 'oral', gradeName: 'الصف العاشر', subjectName: 'الرياضيات', topic: 'قانون الجيوب',
  objectives: ['يحلّ مثلثًا باستخدام قانون الجيوب'], lang: 'arabic',
};
/** The sheet on screen when «ولّد من جديد» is pressed. */
const held = () => buildOfflineAssessmentSheet({
  methodId: 'oral', subject: form.subjectName, grade: form.gradeName, topic: form.topic,
  objectives: form.objectives, language: 'arabic', contextSource: 'teacher',
});
const grounded = () => resolveGeneratorGrounding(form.topic, 'ar');
const free = () => resolveGeneratorGrounding('لو كنت وزير التربية ليوم واحد', 'ar', { scope: { gradeId: 'grade-6' } });

describe('buildAssessmentMethodRequest', () => {
  it('is always the teacher\'s own request, grounded or not', () => {
    assert.equal(buildAssessmentMethodRequest(form, grounded()).contextSource, 'teacher');
    assert.equal(buildAssessmentMethodRequest(form, free()).contextSource, 'teacher');
  });
  it('passes the lesson\'s own subject through, never the maths default', () => {
    const req = buildAssessmentMethodRequest({ ...form, subjectName: 'الكيمياء' }, grounded());
    assert.equal(req.subject, 'الكيمياء');
  });
  it('carries method, objectives and language', () => {
    const req = buildAssessmentMethodRequest({ ...form, methodId: 'exit-ticket', objectives: ['أ', 'ب'], lang: 'english' }, grounded());
    assert.equal(req.methodId, 'exit-ticket');
    assert.deepEqual(req.objectives, ['أ', 'ب']);
    assert.equal(req.language, 'english');
  });
  it('adds gradeLevel and regenerate only when set', () => {
    const plain = buildAssessmentMethodRequest(form, grounded());
    assert.ok(!('gradeLevel' in plain) && !('regenerate' in plain));
    const set = buildAssessmentMethodRequest({ ...form, gradeLevel: 'الصف الأول', regenerate: true, previous: held() }, grounded());
    assert.equal(set.gradeLevel, 'الصف الأول');
    assert.equal(set.regenerate, true);
  });
  it('a regenerate says what is on screen, so the server can steer off it', () => {
    const previous = held();
    const req = buildAssessmentMethodRequest({ ...form, regenerate: true, previous }, grounded());
    assert.ok(req.avoid!.includes(previous.task.items[1]!.text));
    assert.ok(!('excludeVariantIds' in req), 'nothing from this tool is pooled, so there is no id to exclude');
    const pooled = buildAssessmentMethodRequest({ ...form, regenerate: true, previous: { ...previous, variantId: 'v1' } }, grounded());
    assert.deepEqual(pooled.excludeVariantIds, ['v1']);
    const parsed = parseAssessmentRequest(JSON.parse(JSON.stringify(pooled)));
    assert.ok(parsed.ok);
    assert.deepEqual(parsed.value.avoid, pooled.avoid);
    assert.deepEqual(parsed.value.excludeVariantIds, ['v1']);
  });
  it('a first generation sends none of it, whatever is on screen', () => {
    const req = buildAssessmentMethodRequest({ ...form, previous: held() }, grounded());
    assert.ok(!('regenerate' in req) && !('avoid' in req) && !('excludeVariantIds' in req));
  });
  it('an ungrounded topic says so', () => {
    assert.equal(buildAssessmentMethodRequest(form, free()).grounding, 'none');
  });
  it('the body passes the shared parser', () => {
    for (const g of [grounded(), free()]) {
      const parsed = parseAssessmentRequest(JSON.parse(JSON.stringify(buildAssessmentMethodRequest(form, g))));
      assert.ok(parsed.ok, parsed.ok ? '' : parsed.error);
    }
  });
});

describe('mock service', () => {
  it('returns a valid sheet for every method', async () => {
    for (const m of METHODS) {
      const sheet = await aiService.generateAssessmentMethod(buildAssessmentMethodRequest({ ...form, methodId: m.id }, grounded()));
      assert.deepEqual(validateSheet(sheet), [], m.id);
    }
  });
  it('regenerate changes the sheet', async () => {
    const f = { ...form, methodId: 'performance' as const };
    const first = await aiService.generateAssessmentMethod(buildAssessmentMethodRequest(f, grounded()));
    const again = await aiService.generateAssessmentMethod(buildAssessmentMethodRequest({ ...f, regenerate: true, previous: first }, grounded()));
    assert.notDeepEqual(first, again);
  });
});
