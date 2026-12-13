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
import { plainLessonPlan } from '@/services/ai/activityText.ts';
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
