/**
 * A lesson plan reaches the teacher without markdown asterisks.
 *
 * The plan view, its Word/PDF exports and the Ministry form print a field as it
 * stands, and the offline blueprints write «**مختلفة**» — the plan view showed
 * the asterisks for every style that uses them (found 2026-12-13).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { aiService } from '@/services/ai/generators.ts';
import { breakInlineSteps, plainLessonPlan } from '@/services/ai/activityText.ts';
import type { AIRequest, LessonPlanOutput } from '@/services/ai/AIService.ts';

const STYLES = ['direct', 'inquiry', 'collaborative', 'discover-consolidate', 'teach-collaborate'] as const;

function strings(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(strings);
  if (value && typeof value === 'object') return Object.values(value).flatMap(strings);
  return [];
}

describe('lesson plan has no markdown emphasis', () => {
  for (const language of ['arabic', 'english'] as const) {
    it(`the offline plan of every style, in ${language}`, async () => {
      for (const teachingStyle of STYLES) {
        const plan = await aiService.generateLessonPlan({
          topic: language === 'arabic' ? 'قانون الجيوب' : 'Law of Sines',
          subject: language === 'arabic' ? 'الرياضيات' : 'Mathematics',
          grade: language === 'arabic' ? 'الصف العاشر' : 'Grade 10',
          language,
          duration: 45,
          teachingStyle,
        } as AIRequest);
        for (const s of strings(plan)) assert.doesNotMatch(s, /\*\*/, `${teachingStyle}: ${s.slice(0, 80)}`);
      }
    });
  }

  it('a saved plan with asterisks is cleaned, keeping lists, numbers and a lone multiplication sign', () => {
    const saved = {
      title: 'خطة',
      mainActivity: 'سأوزّع أربع بطاقات **مختلفة**:\n1. أ\n2. ب',
      objectives: ['يحسب **كل** الحالات', '2 * 3'],
      duration: 45,
    } as unknown as LessonPlanOutput;
    const plain = plainLessonPlan(saved) as unknown as Record<string, unknown>;
    assert.equal(plain.mainActivity, 'سأوزّع أربع بطاقات مختلفة:\n1. أ\n2. ب');
    assert.deepEqual(plain.objectives, ['يحسب كل الحالات', '2 * 3']);
    assert.equal(plain.duration, 45);
  });
});

describe('numbered steps get a line each', () => {
  it('breaks a live plan\'s inline steps, keeping the lead-in on its line', () => {
    const live = 'شرح مباشر (أنا أفعل): سأنفّذ الخطوات. 1) سأفتح المتصفح. 2) سأكتب العنوان. 3) سأبحث بكلمتين.';
    assert.equal(breakInlineSteps(live),
      'شرح مباشر (أنا أفعل): سأنفّذ الخطوات.\n1) سأفتح المتصفح.\n2) سأكتب العنوان.\n3) سأبحث بكلمتين.');
  });

  it('reads «1.» lists and Arabic-Indic digits', () => {
    assert.equal(breakInlineSteps('الخطوات: 1. أقرأ 2. أحل'), 'الخطوات:\n1. أقرأ\n2. أحل');
    assert.equal(breakInlineSteps('الخطوات: ١) أقرأ ٢) أحل'), 'الخطوات:\n١) أقرأ\n٢) أحل');
  });

  it('leaves text alone that is not a list, or is already one', () => {
    for (const text of [
      'افتح الكتاب صفحة 3. ثم حلّ',            // a sentence ending in a number
      'القيمة 2.5 تقريبًا',                    // a decimal
      'خطوة واحدة: 1) سأفتح المتصفح',          // one marker is not a list
      'اختر (1) أو (2) من القائمة',            // bracketed numbers
      'سأبدأ:\n1) أ\n2) ب',                    // already one per line
      '2) ب 3) ج',                             // does not count from 1
    ]) assert.equal(breakInlineSteps(text), text, text);
  });

  it('does not join a «1)» list with a «1.» list, and is idempotent', () => {
    const mixed = 'أ 1) س 2. ص';
    assert.equal(breakInlineSteps(mixed), mixed);
    const once = breakInlineSteps('مقدمة 1) أ 2) ب');
    assert.equal(breakInlineSteps(once), once);
  });

  it('plainLessonPlan applies it to every field', () => {
    const plan = plainLessonPlan({ mainActivity: 'ابدأ: 1) **أ** 2) ب' } as unknown as LessonPlanOutput) as unknown as Record<string, string>;
    assert.equal(plan.mainActivity, 'ابدأ:\n1) أ\n2) ب');
  });
});

describe('labelled cards get a line each', () => {
  it('breaks «بطاقة 1: … بطاقة 2: …» written as one paragraph', () => {
    const live = 'سأوزّع أربع بطاقات: بطاقة 1: عرّف المتصفح. بطاقة 2: اذكر محركي بحث. بطاقة 3: ابحث بكلمتين.';
    assert.equal(breakInlineSteps(live),
      'سأوزّع أربع بطاقات:\nبطاقة 1: عرّف المتصفح.\nبطاقة 2: اذكر محركي بحث.\nبطاقة 3: ابحث بكلمتين.');
  });

  it('reads «البطاقة» with or without the article, Arabic-Indic digits and English labels', () => {
    assert.equal(breakInlineSteps('المهام: البطاقة ١: أ البطاقة ٢: ب'), 'المهام:\nالبطاقة ١: أ\nالبطاقة ٢: ب');
    assert.equal(breakInlineSteps('المهام: البطاقة 1: أ بطاقة 2: ب'), 'المهام:\nالبطاقة 1: أ\nبطاقة 2: ب');
    assert.equal(breakInlineSteps('Cards: Card 1: a. Card 2: b.'), 'Cards:\nCard 1: a.\nCard 2: b.');
  });

  it('leaves text alone that is not a labelled list, or is already one', () => {
    for (const text of [
      'افتح الكتاب صفحة 3: التمارين',           // one label is not a list
      'بطاقة 1: أ المجموعة 2: ب',               // two different labels
      'بطاقة 2: أ بطاقة 3: ب',                  // does not count from 1
      'الصفحة 1 ثم الصفحة 2',                   // no colon: a reference, not a heading
      'سأوزّع:\nبطاقة 1: أ\nبطاقة 2: ب',       // already one per line
    ]) assert.equal(breakInlineSteps(text), text, text);
  });

  it('works beside a numbered list, and is idempotent', () => {
    const text = 'خطوات: 1) أوزّع البطاقات 2) أراقب. بطاقة 1: أ بطاقة 2: ب';
    const once = breakInlineSteps(text);
    assert.equal(once, 'خطوات:\n1) أوزّع البطاقات\n2) أراقب.\nبطاقة 1: أ\nبطاقة 2: ب');
    assert.equal(breakInlineSteps(once), once);
  });
});
