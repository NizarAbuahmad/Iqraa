import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizePlanValues } from '@workspace/curriculum/values';
import { lessonValuesFor } from '../planValues.ts';
import { aiService } from '../ai/generators.ts';
import { KB_LESSONS, getBookForLesson } from '../knowledgeBase.ts';
import type { AIRequest } from '../ai/AIService.ts';

(aiService as unknown as { delay: () => Promise<void> }).delay = async () => {};

const kb = (over: object = {}) => ({ id: 'L1', unitId: 'U1', titleAr: 'التعاون في حل المسائل', objectives: ['يتعاون مع زملائه'], ...over }) as never;

test('no kb lesson means no values', () => {
  assert.deepEqual(lessonValuesFor(null, {}), []);
});

test('a lesson whose title and outcomes match the list gets list values', () => {
  const v = lessonValuesFor(kb(), { lessonId: 'L1' });
  assert.ok(v.length >= 1);
  assert.ok(v.every(x => x.source === 'list'));
});

const withValues = KB_LESSONS.find(l => getBookForLesson(l) && lessonValuesFor(l, { lessonId: l.id }).length > 0);

const req = (l: NonNullable<typeof withValues>, language: 'arabic' | 'english'): AIRequest => {
  const b = getBookForLesson(l)!;
  return { grade: b.gradeId, subject: b.subjectId, topic: l.titleAr, lessonId: l.id, language, duration: 45, teachingStyle: 'direct' } as AIRequest;
};

test('the offline Arabic plan for a lesson with candidates carries exactly those values; an English plan carries none', async () => {
  assert.ok(withValues, 'at least one catalog lesson must match a list keyword');
  const ar = await aiService.generateLessonPlan(req(withValues, 'arabic'));
  assert.deepEqual(ar.values, lessonValuesFor(withValues, { lessonId: withValues.id }));
  assert.ok(ar.values!.length >= 1 && ar.values!.length <= 3);
  assert.ok(ar.values!.every(v => v.how.startsWith('سأ')));
  const en = await aiService.generateLessonPlan(req(withValues, 'english'));
  assert.equal(en.values, undefined);
});

test('the live reply is reduced to the candidates (an invented value never reaches the plan)', () => {
  const candidates = lessonValuesFor(withValues!, { lessonId: withValues!.id });
  const out = sanitizePlanValues([{ value: 'قيمة مخترعة', how: 'سأفعل شيئًا.', source: 'list' }, ...candidates], candidates);
  assert.deepEqual(out.map(v => v.value), candidates.map(v => v.value));
});
